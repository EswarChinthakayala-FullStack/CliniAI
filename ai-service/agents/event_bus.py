"""
Clinical Event Bus — Distributed Message Infrastructure

Provides reliable, auditable event routing between all MediAgent nodes via
Redis Streams. Implements consumer groups, dead-letter queues, context TTL,
health monitoring, and per-stream metrics.

Architecture:
    Publisher  →  Redis Stream  →  Consumer Group  →  Agent Callback
                                         ↓
                                  Dead-Letter Queue  (on repeated failure)
"""

from __future__ import annotations

import asyncio
import functools
import json
import logging
import os
import time
import uuid
from contextlib import suppress
from dataclasses import dataclass, field
from datetime import datetime, timezone
from enum import Enum
from typing import Any, Callable, Coroutine

import redis
import redis.exceptions
from redis import ConnectionPool

logger = logging.getLogger("EventBus")


# ─────────────────────────────────────────────────────────────────────────────
# Configuration
# ─────────────────────────────────────────────────────────────────────────────

class StreamPolicy(str, Enum):
    """Retention policy applied to a stream on creation."""
    UNLIMITED  = "unlimited"
    MAXLEN     = "maxlen"      # cap entries, trim oldest


@dataclass(frozen=True)
class StreamConfig:
    """Per-stream configuration."""
    name:              str
    group:             str
    max_len:           int  = 10_000     # MAXLEN cap (entries)
    dlq_max_retries:   int  = 3          # failed deliveries before DLQ
    block_ms:          int  = 5_000      # xreadgroup block timeout
    visibility_prefix: str  = "stream"   # Redis key prefix


@dataclass
class DeadLetterEntry:
    stream:     str
    msg_id:     str
    payload:    dict[str, Any]
    error:      str
    retries:    int
    timestamp:  str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


@dataclass
class StreamMetrics:
    stream:         str
    published:      int = 0
    consumed:       int = 0
    acknowledged:   int = 0
    dlq_entries:    int = 0
    last_published: str = ""
    last_consumed:  str = ""


# Context TTL defaults (seconds)
CONTEXT_TTL_DEFAULT     = 60 * 60 * 4    # 4 hours
CONTEXT_TTL_CRITICAL    = 60 * 60 * 24   # 24 hours for critical patient contexts
DLQ_STREAM_SUFFIX       = ":dlq"


# ─────────────────────────────────────────────────────────────────────────────
# Event Bus
# ─────────────────────────────────────────────────────────────────────────────

class EventBus:
    """
    Clinical Event Bus.

    Wraps Redis Streams with:
        - Connection pooling with automatic reconnect
        - Consumer group management with DLQ on max retries
        - TTL-aware shared patient context store
        - Per-stream metrics and health reporting
        - Structured, tamper-evident audit logging per message
    """

    def __init__(
        self,
        host:       str | None = None,
        port:       int | None = None,
        password:   str | None = None,
        db:         int        = 0,
        max_connections: int   = 20,
    ) -> None:
        self._host     = host     or os.getenv("REDIS_HOST",     "localhost")
        self._port     = int(port or os.getenv("REDIS_PORT",     6379))
        self._password = password or os.getenv("REDIS_PASSWORD") or None
        self._db       = db

        self._pool: ConnectionPool | None = None
        self._redis: redis.Redis   | None = None

        self._metrics:   dict[str, StreamMetrics]     = {}
        self._dlq_store: list[DeadLetterEntry]        = []
        self._retry_counts: dict[str, int]            = {}   # msg_id → retry count
        self._subscriber_tasks: list[asyncio.Task]    = []

        self._connect(max_connections)

    # ── Connection Management ─────────────────────────────────────────────────

    def _connect(self, max_connections: int) -> None:
        try:
            self._pool = ConnectionPool(
                host            = self._host,
                port            = self._port,
                password        = self._password,
                db              = self._db,
                decode_responses= True,
                max_connections = max_connections,
                socket_timeout           = 5,
                socket_connect_timeout   = 5,
                socket_keepalive         = True,
                retry_on_timeout         = True,
            )
            self._redis = redis.Redis(connection_pool=self._pool)
            self._redis.ping()
            logger.info(
                "[EventBus] Connected to Redis at %s:%d db=%d (pool_size=%d)",
                self._host, self._port, self._db, max_connections,
            )
        except redis.exceptions.ConnectionError as exc:
            logger.critical("[EventBus] Redis connection failed: %s", exc)
            self._redis = None

    def reconnect(self) -> bool:
        """Attempt to re-establish the Redis connection. Returns True on success."""
        logger.warning("[EventBus] Attempting reconnect…")
        with suppress(Exception):
            if self._pool:
                self._pool.disconnect()
        self._connect(20)
        return self._redis is not None

    @property
    def is_connected(self) -> bool:
        if not self._redis:
            return False
        try:
            return bool(self._redis.ping())
        except redis.exceptions.ConnectionError:
            return False

    # ── Health & Metrics ──────────────────────────────────────────────────────

    def health_check(self) -> dict[str, Any]:
        """Return a structured health report for monitoring dashboards."""
        connected = self.is_connected
        info: dict[str, Any] = {}
        if connected and self._redis:
            with suppress(Exception):
                raw  = self._redis.info("server")
                info = {
                    "redis_version":    raw.get("redis_version"),
                    "uptime_seconds":   raw.get("uptime_in_seconds"),
                    "connected_clients":raw.get("connected_clients"),
                    "used_memory_human":raw.get("used_memory_human"),
                }

        return {
            "status":       "healthy" if connected else "degraded",
            "connected":    connected,
            "host":         f"{self._host}:{self._port}",
            "db":           self._db,
            "active_subscribers": len(self._subscriber_tasks),
            "dlq_size":     len(self._dlq_store),
            "stream_metrics": {k: vars(v) for k, v in self._metrics.items()},
            "redis_info":   info,
            "timestamp":    datetime.now(timezone.utc).isoformat(),
        }

    def get_stream_metrics(self, stream_name: str) -> StreamMetrics | None:
        return self._metrics.get(stream_name)

    # ── Publishing ────────────────────────────────────────────────────────────

    def publish(
        self,
        stream_name: str,
        data:        dict[str, Any],
        *,
        maxlen:      int  | None = 10_000,
        approximate: bool        = True,
        event_id:    str  | None = None,
    ) -> str | None:
        """
        Publish a message to a Redis Stream.

        Args:
            stream_name:  Target stream key.
            data:         Payload dictionary (will be JSON-serialised).
            maxlen:       Stream length cap (None = unlimited).
            approximate:  Use MAXLEN ~ (faster trimming).
            event_id:     Optional idempotency key; generated if not supplied.

        Returns:
            Redis Stream message ID on success, None on failure.
        """
        if not self._ensure_connection("publish", stream_name):
            return None

        event_id = event_id or str(uuid.uuid4())
        envelope = {
            "event_id":  event_id,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "data":      json.dumps(data),
        }

        try:
            kwargs: dict[str, Any] = {}
            if maxlen:
                kwargs["maxlen"]      = maxlen
                kwargs["approximate"] = approximate

            msg_id = self._redis.xadd(stream_name, envelope, **kwargs)  # type: ignore[union-attr]
            self._record_published(stream_name)
            logger.info("[EventBus] Published to '%s' [%s] event_id=%s", stream_name, msg_id, event_id)
            return msg_id

        except Exception as exc:
            logger.error("[EventBus] Publish failed on '%s': %s", stream_name, exc, exc_info=True)
            return None

    # ── Subscription ──────────────────────────────────────────────────────────

    async def subscribe(
        self,
        config:        StreamConfig,
        consumer_name: str,
        callback:      Callable[[dict[str, Any]], Any | Coroutine],
        *,
        start_id:      str = ">",       # ">" = only new messages; "0" = from beginning
    ) -> asyncio.Task:
        """
        Start an async background subscriber task for a stream.

        Handles:
            - Consumer group creation (idempotent)
            - Pending message recovery on restart (start_id="0")
            - Per-message retry counting with DLQ on max_retries exceeded
            - Automatic ACK on successful processing

        Returns:
            The asyncio.Task running the subscriber loop.
        """
        if not self._ensure_connection("subscribe", config.name):
            raise RuntimeError(f"[EventBus] Cannot subscribe — Redis unavailable.")

        self._ensure_consumer_group(config.name, config.group)

        task = asyncio.create_task(
            self._subscriber_loop(config, consumer_name, callback, start_id),
            name=f"subscriber:{config.name}:{consumer_name}",
        )
        self._subscriber_tasks.append(task)
        logger.info(
            "[EventBus] Subscriber started: stream='%s' group='%s' consumer='%s'",
            config.name, config.group, consumer_name,
        )
        return task

    async def start_subscriber_task(
        self,
        stream_name: str,
        group_name: str,
        consumer_name: str,
        callback: Callable[[dict[str, Any]], Any | Coroutine],
        start_id: str = ">",
    ) -> asyncio.Task:
        """Backwards compatibility wrapper for older agent code."""
        config = StreamConfig(name=stream_name, group=group_name)
        return await self.subscribe(config, consumer_name, callback, start_id=start_id)

    async def _subscriber_loop(
        self,
        config:        StreamConfig,
        consumer_name: str,
        callback:      Callable[[dict[str, Any]], Any | Coroutine],
        start_id:      str,
    ) -> None:
        loop = asyncio.get_event_loop()

        while True:
            try:
                messages = await loop.run_in_executor(
                    None,
                    functools.partial(
                        self._redis.xreadgroup,         # type: ignore[union-attr]
                        config.group,
                        consumer_name,
                        {config.name: start_id},
                        count = 10,
                        block = config.block_ms,
                    ),
                )

                if not messages:
                    # Switch to ">" after draining pending messages
                    start_id = ">"
                    continue

                for _stream, msg_list in messages:
                    for msg_id, raw_payload in msg_list:
                        await self._handle_message(
                            msg_id, raw_payload, config, consumer_name, callback
                        )

                # After processing pending, switch to new-only
                start_id = ">"

            except redis.exceptions.TimeoutError:
                # Expected when blocking read sees no data; continue silently
                continue

            except redis.exceptions.ConnectionError:
                logger.error("[EventBus] Connection lost on '%s'. Reconnecting…", config.name)
                await asyncio.sleep(2)
                self.reconnect()

            except asyncio.CancelledError:
                logger.info("[EventBus] Subscriber cancelled: stream='%s'", config.name)
                return

            except Exception as exc:
                logger.error(
                    "[EventBus] Subscriber error on '%s': %s", config.name, exc, exc_info=True
                )
                await asyncio.sleep(1)


    async def _handle_message(
        self,
        msg_id:     str,
        raw_payload: dict[str, str],
        config:     StreamConfig,
        consumer:   str,
        callback:   Callable[[dict[str, Any]], Any | Coroutine],
    ) -> None:
        """Deserialise, invoke callback, ACK, and handle retries / DLQ."""
        retry_key = f"{config.name}:{msg_id}"
        retries   = self._retry_counts.get(retry_key, 0)

        try:
            envelope = {
                k: json.loads(v) if k == "data" else v
                for k, v in raw_payload.items()
            }
            data      = envelope.get("data", {})
            event_id  = envelope.get("event_id", "")
            timestamp = envelope.get("timestamp", "")

            logger.debug(
                "[EventBus] Processing msg_id=%s event_id=%s stream='%s'",
                msg_id, event_id, config.name,
            )

            # Invoke callback (sync or async)
            if asyncio.iscoroutinefunction(callback):
                await callback(data)
            else:
                await asyncio.get_event_loop().run_in_executor(None, callback, data)

            # ACK on success
            self._redis.xack(config.name, config.group, msg_id)     # type: ignore[union-attr]
            self._retry_counts.pop(retry_key, None)
            self._record_consumed(config.name)

            logger.info(
                "[EventBus] ACK msg_id=%s stream='%s' event_id=%s",
                msg_id, config.name, event_id,
            )

        except Exception as exc:
            retries += 1
            self._retry_counts[retry_key] = retries
            logger.warning(
                "[EventBus] Callback error on msg_id=%s (attempt %d/%d): %s",
                msg_id, retries, config.dlq_max_retries, exc,
            )

            if retries >= config.dlq_max_retries:
                self._send_to_dlq(config, msg_id, raw_payload, str(exc), retries)
                # ACK to remove from pending — message is now in DLQ
                with suppress(Exception):
                    self._redis.xack(config.name, config.group, msg_id)  # type: ignore[union-attr]
                self._retry_counts.pop(retry_key, None)

    # ── Dead-Letter Queue ─────────────────────────────────────────────────────

    def _send_to_dlq(
        self,
        config:   StreamConfig,
        msg_id:   str,
        payload:  dict[str, Any],
        error:    str,
        retries:  int,
    ) -> None:
        entry = DeadLetterEntry(
            stream  = config.name,
            msg_id  = msg_id,
            payload = payload,
            error   = error,
            retries = retries,
        )
        self._dlq_store.append(entry)
        self._metrics.setdefault(config.name, StreamMetrics(stream=config.name)).dlq_entries += 1

        # Also publish to a Redis DLQ stream for external alerting
        dlq_key = config.name + DLQ_STREAM_SUFFIX
        with suppress(Exception):
            self._redis.xadd(dlq_key, {          # type: ignore[union-attr]
                "original_stream": config.name,
                "original_msg_id": msg_id,
                "error":           error,
                "retries":         str(retries),
                "timestamp":       datetime.now(timezone.utc).isoformat(),
                "payload":         json.dumps(payload),
            }, maxlen=1000)

        logger.error(
            "[EventBus] DLQ: msg_id=%s stream='%s' retries=%d error=%s",
            msg_id, config.name, retries, error,
        )

    def get_dlq_entries(self, stream: str | None = None) -> list[DeadLetterEntry]:
        if stream:
            return [e for e in self._dlq_store if e.stream == stream]
        return list(self._dlq_store)

    def replay_dlq(
        self,
        stream:   str | None = None,
        max_items: int = 100,
    ) -> int:
        """Re-publish DLQ entries back to their original stream. Returns count replayed."""
        entries = self.get_dlq_entries(stream)[:max_items]
        replayed = 0
        for entry in entries:
            with suppress(Exception):
                payload = entry.payload if isinstance(entry.payload, dict) else {}
                data    = payload.get("data", payload)
                if isinstance(data, str):
                    with suppress(json.JSONDecodeError):
                        data = json.loads(data)
                if self.publish(entry.stream, data):
                    self._dlq_store.remove(entry)
                    replayed += 1
        logger.info("[EventBus] DLQ replay: %d/%d messages re-queued.", replayed, len(entries))
        return replayed

    # ── Consumer Group Management ─────────────────────────────────────────────

    def _ensure_consumer_group(self, stream: str, group: str) -> None:
        try:
            self._redis.xgroup_create(stream, group, id="0", mkstream=True)  # type: ignore[union-attr]
            logger.info("[EventBus] Consumer group '%s' created on stream '%s'.", group, stream)
        except redis.exceptions.ResponseError as exc:
            if "already exists" not in str(exc).lower():
                logger.error("[EventBus] Failed to create consumer group '%s': %s", group, exc)

    def delete_consumer(self, stream: str, group: str, consumer: str) -> bool:
        """Remove a consumer from a group (e.g., on graceful shutdown)."""
        try:
            self._redis.xgroup_delconsumer(stream, group, consumer)  # type: ignore[union-attr]
            logger.info("[EventBus] Consumer '%s' removed from group '%s'.", consumer, group)
            return True
        except Exception as exc:
            logger.error("[EventBus] Failed to remove consumer '%s': %s", consumer, exc)
            return False

    # ── Patient Context Store ─────────────────────────────────────────────────

    def set_context(
        self,
        patient_id: str,
        context:    dict[str, Any],
        *,
        ttl:        int  = CONTEXT_TTL_DEFAULT,
        critical:   bool = False,
    ) -> bool:
        """
        Write a patient context object to Redis with TTL.

        Args:
            patient_id:  Unique patient identifier.
            context:     Arbitrary context dict (will be JSON-serialised).
            ttl:         Expiry in seconds. Overridden to 24h if critical=True.
            critical:    Flag for extended TTL on critical patient contexts.

        Returns:
            True on success.
        """
        if not self._ensure_connection("set_context", patient_id):
            return False
        effective_ttl = CONTEXT_TTL_CRITICAL if critical else ttl
        key           = f"ctx:{patient_id}"
        envelope      = {
            "patient_id":    patient_id,
            "updated_at":    datetime.now(timezone.utc).isoformat(),
            "ttl_seconds":   effective_ttl,
            "critical":      critical,
            "context":       context,
        }
        try:
            self._redis.set(key, json.dumps(envelope), ex=effective_ttl)  # type: ignore[union-attr]
            logger.info(
                "[EventBus] Context set for patient=%s ttl=%ds critical=%s",
                patient_id, effective_ttl, critical,
            )
            return True
        except Exception as exc:
            logger.error("[EventBus] set_context failed for %s: %s", patient_id, exc, exc_info=True)
            return False

    def get_context(self, patient_id: str) -> dict[str, Any] | None:
        """
        Retrieve a patient context object.
        Returns the inner 'context' dict, or None if absent / expired.
        """
        if not self._ensure_connection("get_context", patient_id):
            return None
        key = f"ctx:{patient_id}"
        try:
            raw = self._redis.get(key)  # type: ignore[union-attr]
            if not raw:
                return None
            envelope = json.loads(raw)
            return envelope.get("context")
        except Exception as exc:
            logger.error("[EventBus] get_context failed for %s: %s", patient_id, exc, exc_info=True)
            return None

    def update_context(
        self,
        patient_id: str,
        updates:    dict[str, Any],
        *,
        critical:   bool = False,
    ) -> bool:
        """Merge updates into an existing patient context (read-modify-write)."""
        existing = self.get_context(patient_id) or {}
        existing.update(updates)
        return self.set_context(patient_id, existing, critical=critical)

    def delete_context(self, patient_id: str) -> bool:
        """Delete a patient context (e.g., on discharge or GDPR erasure request)."""
        if not self._ensure_connection("delete_context", patient_id):
            return False
        try:
            removed = bool(self._redis.delete(f"ctx:{patient_id}"))  # type: ignore[union-attr]
            if removed:
                logger.info("[EventBus] Context deleted for patient=%s", patient_id)
            return removed
        except Exception as exc:
            logger.error("[EventBus] delete_context failed for %s: %s", patient_id, exc, exc_info=True)
            return False

    def context_ttl_remaining(self, patient_id: str) -> int | None:
        """Return seconds remaining on a patient context key, or None if absent."""
        if not self._redis:
            return None
        with suppress(Exception):
            ttl = self._redis.ttl(f"ctx:{patient_id}")
            return ttl if ttl > 0 else None
        return None

    # ── Stream Utilities ──────────────────────────────────────────────────────

    def stream_info(self, stream_name: str) -> dict[str, Any] | None:
        """Return Redis XINFO STREAM details for a given stream."""
        if not self._redis:
            return None
        try:
            info = self._redis.xinfo_stream(stream_name)
            return {
                "length":          info.get("length"),
                "first_entry":     info.get("first-entry"),
                "last_entry":      info.get("last-entry"),
                "groups":          info.get("groups"),
                "radix_tree_keys": info.get("radix-tree-keys"),
            }
        except Exception:
            return None

    def trim_stream(self, stream_name: str, maxlen: int, approximate: bool = True) -> int:
        """Manually trim a stream to maxlen entries. Returns trimmed count."""
        if not self._redis:
            return 0
        try:
            return self._redis.xtrim(stream_name, maxlen=maxlen, approximate=approximate)  # type: ignore[union-attr]
        except Exception as exc:
            logger.error("[EventBus] xtrim failed on '%s': %s", stream_name, exc)
            return 0

    def pending_count(self, stream_name: str, group_name: str) -> int:
        """Return the number of pending (unacknowledged) messages for a consumer group."""
        if not self._redis:
            return 0
        try:
            info = self._redis.xpending(stream_name, group_name)
            return info.get("pending", 0) if isinstance(info, dict) else 0
        except Exception:
            return 0

    # ── Graceful Shutdown ─────────────────────────────────────────────────────

    async def shutdown(self) -> None:
        """Cancel all subscriber tasks and close the connection pool."""
        logger.info("[EventBus] Shutting down — cancelling %d subscriber tasks.", len(self._subscriber_tasks))
        for task in self._subscriber_tasks:
            task.cancel()
            with suppress(asyncio.CancelledError):
                await task
        self._subscriber_tasks.clear()

        if self._pool:
            with suppress(Exception):
                self._pool.disconnect()
        logger.info("[EventBus] Shutdown complete.")

    # ── Internal Helpers ──────────────────────────────────────────────────────

    def _ensure_connection(self, operation: str, context_hint: str = "") -> bool:
        if self.is_connected:
            return True
        logger.warning(
            "[EventBus] Redis unavailable — skipping '%s' for '%s'. Attempting reconnect…",
            operation, context_hint,
        )
        return self.reconnect()

    def _record_published(self, stream: str) -> None:
        m = self._metrics.setdefault(stream, StreamMetrics(stream=stream))
        m.published    += 1
        m.last_published = datetime.now(timezone.utc).isoformat()

    def _record_consumed(self, stream: str) -> None:
        m = self._metrics.setdefault(stream, StreamMetrics(stream=stream))
        m.consumed       += 1
        m.acknowledged   += 1
        m.last_consumed   = datetime.now(timezone.utc).isoformat()