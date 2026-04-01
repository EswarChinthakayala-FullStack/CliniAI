import pymysql
import os
from dotenv import load_dotenv

# Load backend .env for database credentials
load_dotenv(os.path.abspath(os.path.join(os.getcwd(), "backend/.env")))

DB_CONFIG = {
    "host": os.getenv("DB_HOST", "127.0.0.1"),
    "user": os.getenv("DB_USER", "root"),
    "password": os.getenv("DB_PASSWORD", ""),
    "database": os.getenv("DB_NAME", "mediagents_db"),
    "port": int(os.getenv("DB_PORT", 3306)),
    "charset": "utf8mb4"
}

def create_refill_table():
    conn = pymysql.connect(**DB_CONFIG)
    try:
        with conn.cursor() as cursor:
            sql = """
            CREATE TABLE IF NOT EXISTS refill_requests (
                id CHAR(36) PRIMARY KEY,
                patient_id CHAR(36) NOT NULL,
                drug_name VARCHAR(200) NOT NULL,
                status ENUM('pending', 'approved', 'rejected') DEFAULT 'pending',
                requested_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                processed_at DATETIME,
                notes TEXT,
                CONSTRAINT refill_requests_ibfk_1 FOREIGN KEY (patient_id) REFERENCES patients (id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
            """
            cursor.execute(sql)
            print("Table 'refill_requests' created or already exists.")
        conn.commit()
    finally:
        conn.close()

if __name__ == "__main__":
    create_refill_table()
