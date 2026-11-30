// Dados do projeto Firebase do ECD Run
// (Console do Firebase > Configurações do projeto > Seus apps > App da Web).
// Estes valores não são senha: podem ficar no GitHub. A proteção fica nas regras (firestore.rules).
// Enquanto apiKey começar com "COLE", o app roda em MODO LOCAL (só neste aparelho, sem login), para testar.
export const firebaseConfig = {
  apiKey: "COLE_AQUI_A_API_KEY",
  authDomain: "",
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: ""
};

// Identificador da corrida no banco. Para cada cliente/corrida, use um nome diferente.
export const EVENTO = "ecd-run";

// Dono do sistema (ECD): entra sempre como administrador. Tem que ser igual ao e-mail em firestore.rules.
export const DONO = "eduardoduartecostaduarte@gmail.com";
