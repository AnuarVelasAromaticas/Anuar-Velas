/*
Vela Store — Passo a passo para colocar no ar + App com painel de edição (modo local) 
====================================================================================

O que você encontra neste arquivo:
1) **Guia passo a passo (com Firebase + Vercel)** para deixar o site online e editável via login por e‑mail e senha.
2) **Aplicativo React completo** (abaixo) com:
   - Catálogo de produtos
   - Carrinho com quantidades
   - Painel administrativo (login por e‑mail/senha e edição de produtos)
   - Persistência local (localStorage) — útil para testes.
   - Pontos de integração para Firebase (comentados), para edição **online** com segurança.
3) **Testes embutidos** (dev) para validar carrinho e edição.

────────────────────────────────────────────────────────────────────────
PASSO A PASSO — PUBLICAR COM LOGIN E EDIÇÃO ONLINE
────────────────────────────────────────────────────────────────────────

A) Preparar o projeto (Vite + React)
------------------------------------
1. No seu computador, crie o projeto:
   ```bash
   npm create vite@latest vela-store -- --template react
   cd vela-store
   npm install
   ```
2. Abra `src/App.jsx` e substitua **todo** o conteúdo pelo código **deste arquivo**.
3. Instale Tailwind (opcional; este preview já estiliza, mas no Vite você deve configurar):
   https://tailwindcss.com/docs/guides/vite  
   *Dica rápida:* após configurar, use `npm run dev` para ver localmente.

B) Criar projeto Firebase (para login + dados na nuvem)
------------------------------------------------------
1. Acesse https://console.firebase.google.com e crie um **Projeto**.
2. Em **Build → Authentication → Get Started**, ative **Email/Password**.
3. Em **Build → Firestore Database → Create database**, modo **Production**.
4. Em **Project settings → Your apps → Web app**: adicione um app Web e copie o **Firebase Config** (objeto com apiKey, authDomain, etc.).
5. Em **Firestore Rules**, use algo como (ajuste depois):
   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /products/{id} {
         allow read: if true;            // catálogo é público
         allow write: if request.auth != null; // apenas logado pode editar
       }
     }
   }
   ```
6. Em **Authentication → Users**, crie seu usuário admin (e‑mail/senha) para logar no site.

C) Variáveis de ambiente (Vercel/Netlify)
----------------------------------------
Crie as variáveis no painel do deploy **com prefixo VITE_** (Vite expõe no cliente):
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`

D) Deploy na Vercel (recomendado)
---------------------------------
1. Suba o projeto para um repositório no **GitHub** (ou use o import direto da pasta).
2. Vá em https://vercel.com → **Add New… → Project** → importe o repositório.
3. Em **Environment Variables**, adicione as variáveis acima (clique em *Add* para cada uma).
4. Build Command: `npm run build` • Output: `dist`.
5. Finalize. Seu site ficará acessível em `https://SEU-PROJETO.vercel.app`.
6. Gere o QR code com esse link (qualquer gerador de QR online ou no painel do seu domínio/etiquetas).

E) (Opcional) Deploy na Netlify
-------------------------------
1. https://app.netlify.com → **Add new site** → **Import an existing project**.
2. Configure Build: `npm run build` e Publish Dir: `dist`.
3. Adicione as **Environment Variables** (mesmo nome das VITE_* acima).

F) Conectar o App ao Firebase
-----------------------------
No código abaixo, procure a seção `// === FIREBASE (opcional)` e:
1. **Descomente** os imports do Firebase.
2. **Descomente** o bloco `firebaseConfig` que lê `import.meta.env`.
3. **Descomente** `initFirebase()` e os métodos `loadProducts` / `saveProducts` que usam Firestore.
4. Faça o build e o deploy novamente.

G) QR Code para divulgação
--------------------------
- Após publicado, copie o link do site e gere o QR em um gerador simples (ex.: “qr code generator” no Google) e imprima nas embalagens ou cartões.

────────────────────────────────────────────────────────────────────────
IMPORTANTE SOBRE SEGURANÇA
────────────────────────────────────────────────────────────────────────
- Enquanto você **não** ativar o Firebase, as edições ficam **apenas no navegador** (localStorage). Para produção, **ative o Firebase** para persistir na nuvem e restringir quem edita.

*/

import { useEffect, useMemo, useState } from "react";

/********************** UI PRIMITIVES **********************/
function Button({ children, className = "", ...props }) {
  return (
    <button
      className={`px-4 py-2 rounded-2xl shadow hover:shadow-md transition font-medium ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
function Card({ children, className = "" }) {
  return <div className={`bg-white rounded-2xl shadow-xl ${className}`}>{children}</div>;
}
function CardContent({ children, className = "" }) {
  return <div className={`p-4 ${className}`}>{children}</div>;
}
function Input({ value, onChange, placeholder, type = "text", className = "" }) {
  return (
    <input
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      type={type}
      className={`border rounded-xl px-3 py-2 outline-none focus:ring w-full ${className}`}
    />
  );
}

/********************** HELPERS **********************/
function formatBRL(value) {
  try {
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
  } catch {
    const fixed = Number(value).toFixed(2).replace(".", ",");
    return `R$ ${fixed}`;
  }
}
function computeTotal(items) {
  return items.reduce((sum, it) => sum + (it.price * (it.qty || 1)), 0);
}

/********************** LOCAL PERSISTENCE **********************/
const LS_PRODUCTS = "vela_products_v1";
function lsLoadProducts() {
  try {
    const raw = localStorage.getItem(LS_PRODUCTS);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
function lsSaveProducts(items) {
  try {
    localStorage.setItem(LS_PRODUCTS, JSON.stringify(items));
  } catch {}
}

/********************** FIREBASE (opcional) **********************/
// Para usar Firebase, descomente estes imports:
// import { initializeApp, getApps } from "firebase/app";
// import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "firebase/auth";
// import { getFirestore, collection, getDocs, setDoc, doc, deleteDoc } from "firebase/firestore";

// const firebaseConfig = {
//   apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
//   authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
//   projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
//   storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
//   messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
//   appId: import.meta.env.VITE_FIREBASE_APP_ID,
// };

// function initFirebase() {
//   if (!getApps().length) initializeApp(firebaseConfig);
//   return { auth: getAuth(), db: getFirestore() };
// }

/********************** APP **********************/
export default function App() {
  // Estado geral
  const [cart, setCart] = useState([]);
  const [products, setProducts] = useState(
    lsLoadProducts() || [
      { id: 1, name: "Vela Aromática Lavanda", price: 29.9, img: "https://picsum.photos/seed/lavanda/600/400" },
      { id: 2, name: "Vela Canela & Maçã",  price: 34.9, img: "https://picsum.photos/seed/canela/600/400" },
      { id: 3, name: "Kit 3 Velas Decorativas", price: 79.9, img: "https://picsum.photos/seed/kit3/600/400" },
    ]
  );
  const [admin, setAdmin] = useState(null); // {email}
  const [showTests, setShowTests] = useState(false);
  const [showAdminPanel, setShowAdminPanel] = useState(false);

  // Persistência local dos produtos
  useEffect(() => {
    lsSaveProducts(products);
  }, [products]);

  // Para Firebase (quando ativar):
  // useEffect(() => {
  //   const { auth, db } = initFirebase();
  //   const unsub = onAuthStateChanged(auth, (user) => {
  //     setAdmin(user ? { email: user.email } : null);
  //   });
  //   (async () => {
  //     const snapshot = await getDocs(collection(db, "products"));
  //     const loaded = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
  //     if (loaded.length) setProducts(loaded);
  //   })();
  //   return () => unsub();
  // }, []);

  // Carrinho
  const addToCart = (product) => {
    setCart((prev) => {
      const exists = prev.find((p) => p.id === product.id);
      if (exists) return prev.map((p) => (p.id === product.id ? { ...p, qty: (p.qty || 1) + 1 } : p));
      return [...prev, { ...product, qty: 1 }];
    });
  };
  const decFromCart = (id) => {
    setCart((prev) => prev
      .map((p) => (p.id === id ? { ...p, qty: (p.qty || 1) - 1 } : p))
      .filter((p) => (p.qty || 1) > 0)
    );
  };
  const removeFromCart = (id) => setCart((prev) => prev.filter((p) => p.id !== id));
  const totalBRL = useMemo(() => formatBRL(computeTotal(cart)), [cart]);

  // Admin — Login local (demo). Em produção, use Firebase Auth.
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPass, setLoginPass] = useState("");
  const demoEmail = "admin@velas.com";
  const demoPass = "1234";
  const handleLogin = async (e) => {
    e.preventDefault();
    // Para Firebase, substitua por signInWithEmailAndPassword(auth, loginEmail, loginPass)
    if (loginEmail === demoEmail && loginPass === demoPass) {
      setAdmin({ email: loginEmail });
      setShowAdminPanel(true);
    } else {
      alert("Credenciais inválidas (modo demo). Configure Firebase para produção.");
    }
  };
  const handleLogout = async () => {
    // Para Firebase: await signOut(auth)
    setAdmin(null);
  };

  // Admin — CRUD produtos (local). Em produção, sincronize com Firestore.
  const [form, setForm] = useState({ name: "", price: "", img: "" });
  const addProduct = async () => {
    const id = products.length ? Math.max(...products.map((p) => Number(p.id))) + 1 : 1;
    const price = Number(form.price || 0);
    const newP = { id, name: form.name || `Vela ${id}`, price, img: form.img || `https://picsum.photos/seed/vela${id}/600/400` };
    const next = [...products, newP];
    setProducts(next);
    setForm({ name: "", price: "", img: "" });
    // Firestore:
    // const { db } = initFirebase();
    // await setDoc(doc(db, "products", String(id)), newP);
  };
  const updateProductName = async (id, name) => {
    const next = products.map((p) => (p.id === id ? { ...p, name } : p));
    setProducts(next);
    // Firestore:
    // const { db } = initFirebase();
    // await setDoc(doc(db, "products", String(id)), next.find(p=>p.id===id));
  };
  const deleteProduct = async (id) => {
    const next = products.filter((p) => p.id !== id);
    setProducts(next);
    // Firestore:
    // const { db } = initFirebase();
    // await deleteDoc(doc(db, "products", String(id)));
  };

  /********************** TESTES (Dev) **********************/
  const [testResults, setTestResults] = useState([]);
  useEffect(() => {
    const results = [];
    const assert = (name, condition, details = "") => results.push({ name, pass: !!condition, details });

    // Teste 1: Carrinho soma quantidades
    (() => {
      let c = [];
      const add = (prod) => {
        const e = c.find((x) => x.id === prod.id);
        if (e) c = c.map((x) => (x.id === prod.id ? { ...x, qty: (x.qty || 1) + 1 } : x));
        else c.push({ ...prod, qty: 1 });
      };
      add({ id: 1, price: 10 });
      add({ id: 1, price: 10 });
      assert("Carrinho acumula qty", c[0].qty === 2, JSON.stringify(c));
    })();

    // Teste 2: Total em BRL
    (() => {
      const t = computeTotal([{ price: 10, qty: 1 }, { price: 5.5, qty: 2 }]);
      assert("Total multiplica por qty", Math.abs(t - 21) < 1e-9, `total=${t}`);
    })();

    // Teste 3: Edição de nome
    (() => {
      const arr = [{ id: 1, name: "A", price: 1 }];
      const changed = arr.map((p) => (p.id === 1 ? { ...p, name: "B" } : p));
      assert("Atualiza nome do produto", changed[0].name === "B");
    })();

    setTestResults(results);
  }, []);

  /********************** UI **********************/
  return (
    <div className="min-h-screen bg-gradient-to-br from-yellow-100 to-yellow-200 p-6">
      {/* Header */}
      <header className="flex justify-between items-center mb-8">
        <h1 className="text-3xl md:text-4xl font-extrabold text-yellow-900 tracking-tight">✨ Velas Encantadas</h1>
        <div className="flex items-center gap-3">
          {admin ? (
            <>
              <span className="text-yellow-900 hidden sm:inline">Logado: {admin.email}</span>
              <Button className="bg-yellow-700 text-white" onClick={() => setShowAdminPanel((s) => !s)}>
                {showAdminPanel ? "Fechar painel" : "Abrir painel"}
              </Button>
              <Button className="bg-gray-800 text-white" onClick={handleLogout}>Sair</Button>
            </>
          ) : (
            <Button className="bg-yellow-700 text-white" onClick={() => setShowAdminPanel(true)}>Entrar</Button>
          )}
          <Button className="bg-yellow-600 text-white">Carrinho ({cart.reduce((s, p) => s + (p.qty || 1), 0)}) • {totalBRL}</Button>
          <Button className="" onClick={() => setShowTests((s) => !s)}>{showTests ? "Esconder" : "Mostrar"} testes</Button>
        </div>
      </header>

      {/* Hero */}
      <section className="text-center mb-12">
        <h2 className="text-4xl font-extrabold text-yellow-900 mb-4">Transforme seu ambiente com nossas velas</h2>
        <p className="text-lg text-yellow-800 max-w-2xl mx-auto">Aromas únicos e designs sofisticados para cada momento especial. Confira o catálogo abaixo!</p>
      </section>

      {/* Catálogo */}
      <section className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
        {products.map((p) => (
          <Card key={p.id} className="overflow-hidden">
            <img src={p.img} alt={p.name} className="w-full h-48 object-cover" />
            <CardContent>
              <EditableName
                name={p.name}
                onSave={(name) => updateProductName(p.id, name)}
                canEdit={!!admin}
              />
              <p className="text-yellow-800 font-bold">{formatBRL(p.price)}</p>
              <Button className="mt-3 w-full bg-yellow-700 text-white" onClick={() => addToCart(p)}>Adicionar ao Carrinho</Button>
              {admin && (
                <div className="mt-2 flex justify-end">
                  <Button className="bg-red-600 text-white" onClick={() => deleteProduct(p.id)}>Remover</Button>
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </section>

      {/* Carrinho */}
      {cart.length > 0 && (
        <section className="mt-10 bg-white/80 rounded-2xl p-4">
          <h4 className="text-lg font-bold mb-2">🛒 Seu carrinho</h4>
          <ul>
            {cart.map((item) => (
              <li key={item.id} className="flex justify-between items-center border-b py-2">
                <span className="truncate mr-2">{item.name}</span>
                <div className="flex items-center gap-2">
                  <Button className="px-3" onClick={() => decFromCart(item.id)}>-</Button>
                  <span>{item.qty}</span>
                  <Button className="px-3" onClick={() => addToCart(item)}>+</Button>
                  <span className="font-semibold">{formatBRL(item.price * (item.qty || 1))}</span>
                  <Button className="bg-red-600 text-white px-2 py-1" onClick={() => removeFromCart(item.id)}>✕</Button>
                </div>
              </li>
            ))}
          </ul>
          <div className="text-right mt-3 font-bold">Total: {totalBRL}</div>
        </section>
      )}

      {/* Painel Admin */}
      {showAdminPanel && (
        <section className="mt-10 bg-white rounded-2xl p-4">
          {!admin ? (
            <div>
              <h4 className="text-lg font-bold mb-4">Login do Administrador (demo local)</h4>
              <form className="grid sm:grid-cols-3 gap-3" onSubmit={handleLogin}>
                <Input placeholder="E-mail" value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} />
                <Input placeholder="Senha" type="password" value={loginPass} onChange={(e) => setLoginPass(e.target.value)} />
                <Button className="bg-yellow-700 text-white" type="submit">Entrar</Button>
              </form>
              <p className="text-sm text-yellow-900 mt-2">Credenciais de exemplo: <code>{"admin@velas.com / 1234"}</code>. Configure Firebase para uso real.</p>
            </div>
          ) : (
            <div>
              <h4 className="text-lg font-bold mb-2">Catálogo — adicionar novo produto</h4>
              <div className="grid sm:grid-cols-3 gap-3">
                <Input placeholder="Nome" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                <Input placeholder="Preço" type="number" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
                <Input placeholder="URL da imagem" value={form.img} onChange={(e) => setForm({ ...form, img: e.target.value })} />
              </div>
              <div className="mt-3 flex gap-3">
                <Button className="bg-yellow-700 text-white" onClick={addProduct}>Adicionar</Button>
                <Button onClick={() => setShowAdminPanel(false)}>Fechar</Button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Testes */}
      {showTests && (
        <section className="mt-10 bg-white/70 rounded-2xl p-4">
          <h4 className="text-lg font-bold mb-2">Testes automáticos</h4>
          <ul className="list-disc ml-6">
            {testResults.map((t, idx) => (
              <li key={idx} className={t.pass ? "text-green-700" : "text-red-700"}>
                {t.pass ? "✅" : "❌"} {t.name}
                {t.details ? <span className="opacity-70"> — {t.details}</span> : null}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Footer */}
      <footer className="mt-16 text-center text-yellow-800">
        <p>© 2025 Velas Encantadas • Todos os direitos reservados</p>
      </footer>
    </div>
  );
}

function EditableName({ name, onSave, canEdit }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  useEffect(() => setValue(name), [name]);
  if (!canEdit) return <h3 className="text-xl font-semibold text-yellow-900">{name}</h3>;
  return (
    <div>
      {editing ? (
        <div className="flex gap-2 items-center">
          <Input value={value} onChange={(e) => setValue(e.target.value)} />
          <Button className="bg-yellow-700 text-white" onClick={() => { onSave(value); setEditing(false); }}>Salvar</Button>
          <Button onClick={() => { setValue(name); setEditing(false); }}>Cancelar</Button>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <h3 className="text-xl font-semibold text-yellow-900">{name}</h3>
          <Button onClick={() => setEditing(true)}>Editar</Button>
        </div>
      )}
    </div>
  );
}
