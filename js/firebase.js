import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getDatabase } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyCoX7X_9rPelfDy7b2fxHEaU_H9NQynGBY",
  authDomain: "library-24b76.firebaseapp.com",
  databaseURL: "https://library-24b76-default-rtdb.firebaseio.com",
  projectId: "library-24b76",
  storageBucket: "library-24b76.firebasestorage.app",
  messagingSenderId: "172153886818",
  appId: "1:172153886818:web:4e62a2811359c157a3193b",
  measurementId: "G-RSRSNRJ1FH"
};

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const database = getDatabase(app);
