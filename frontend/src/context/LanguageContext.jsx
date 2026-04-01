import React, { createContext, useContext, useState, useEffect } from 'react';
import { useAuth } from './AuthContext';

const LanguageContext = createContext();

const translations = {
  en: {
    dashboard: "Dashboard",
    appointments: "Appointments",
    medications: "Medications",
    profile: "Profile Settings",
    save: "Save Changes",
    syncing: "Syncing...",
    health_records: "Health Records",
    symptoms: "AI Triage",
    personal_info: "Personal Information"
  },
  es: {
    dashboard: "Panel de control",
    appointments: "Citas",
    medications: "Medicamentos",
    profile: "Ajustes de perfil",
    save: "Guardar cambios",
    syncing: "Sincronizando...",
    health_records: "Registros de salud",
    symptoms: "Triaje IA",
    personal_info: "Información personal"
  },
  fr: {
    dashboard: "Tableau de bord",
    appointments: "Rendez-vous",
    medications: "Médicaments",
    profile: "Paramètres du profil",
    save: "Enregistrer",
    syncing: "Synchronisation...",
    health_records: "Dossiers de santé",
    symptoms: "Triage IA",
    personal_info: "Informations personnelles"
  },
  de: {
    dashboard: "Dashboard",
    appointments: "Termine",
    medications: "Medikamente",
    profile: "Profileinstellungen",
    save: "Speichern",
    syncing: "Synchronisierung...",
    health_records: "Gesundheitsakten",
    symptoms: "KI-Triage",
    personal_info: "Persönliche Daten"
  }
};

export function LanguageProvider({ children }) {
  const { token } = useAuth();
  const [lang, setLang] = useState('en');

  useEffect(() => {
    if (!token) return;
    fetch('http://localhost:5000/api/patients/profile', {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(r => r.json())
      .then(data => {
        if (data.language_pref) {
          setLang(data.language_pref);
        }
      })
      .catch(() => {});
  }, [token]);

  const t = (key) => {
    return translations[lang]?.[key] || translations['en'][key] || key;
  };

  return (
    <LanguageContext.Provider value={{ lang, setLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export const useLanguage = () => useContext(LanguageContext);
