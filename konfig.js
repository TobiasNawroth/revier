// Verbindung zur gemeinsamen Datenbank (Firebase).
// null = die App speichert nur auf diesem Gerät.
// Eingetragen wird hier der Block "firebaseConfig" aus der Firebase-Konsole. Er ist kein Geheimnis:
// Geschützt werden die Daten durch Anmeldung und firestore.rules.
export const firebaseKonfig = {
  apiKey: 'AIzaSyCPc1iyQeFVY7RFKJkACHvAt7bqWA0Uh8c',
  authDomain: 'unser-jagdrevier.firebaseapp.com',
  projectId: 'unser-jagdrevier',
  storageBucket: 'unser-jagdrevier.firebasestorage.app',
  messagingSenderId: '250802872558',
  appId: '1:250802872558:web:3915d0db2061be121613ff'
};

// Google Maps als Kartenhintergrund (freiwillig): Schlüssel für die "Map Tiles API" aus der Google Cloud Console.
// Dort muss ein Zahlungsmittel hinterlegt sein. Schlüssel immer auf die eigene Internetadresse beschränken.
export const googleSchluessel = null;
