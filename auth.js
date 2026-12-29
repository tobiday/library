import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  setPersistence,
  browserLocalPersistence,
  updateProfile
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { auth } from "./firebase.js";

export function getCurrentUser(){ return auth.currentUser; }

export async function initializeAuth(){
  await setPersistence(auth, browserLocalPersistence);
}

export function observeAuth(callback){
  return onAuthStateChanged(auth, callback);
}

export async function login(email,password){
  if(!email || !password) throw new Error("Vui lòng nhập đầy đủ email và mật khẩu.");
  try{
    return await signInWithEmailAndPassword(auth,email.trim(),password);
  }catch(error){
    throw new Error(authErrorMessage(error));
  }
}

export async function register(email,password,displayName=""){
  if(!email || !password) throw new Error("Vui lòng nhập email và mật khẩu.");
  if(password.length < 6) throw new Error("Mật khẩu phải có ít nhất 6 ký tự.");
  try{
    const credential=await createUserWithEmailAndPassword(auth,email.trim(),password);
    if(displayName.trim()) await updateProfile(credential.user,{displayName:displayName.trim()});
    return credential;
  }catch(error){
    throw new Error(authErrorMessage(error));
  }
}

export async function logout(){
  await signOut(auth);
}

export function authErrorMessage(error){
  const code=error?.code||"";
  const messages={
    "auth/invalid-email":"Email không hợp lệ.",
    "auth/user-disabled":"Tài khoản này đã bị vô hiệu hóa.",
    "auth/user-not-found":"Không tìm thấy tài khoản này.",
    "auth/wrong-password":"Mật khẩu không chính xác.",
    "auth/email-already-in-use":"Email này đã được sử dụng.",
    "auth/weak-password":"Mật khẩu quá yếu.",
    "auth/invalid-credential":"Email hoặc mật khẩu không chính xác.",
    "auth/too-many-requests":"Quá nhiều lần thử. Vui lòng thử lại sau.",
    "auth/network-request-failed":"Không thể kết nối Firebase. Kiểm tra mạng và thử lại."
  };
  return messages[code]||"Không thể xác thực tài khoản. Vui lòng thử lại.";
}
