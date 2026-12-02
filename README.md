# ECD Run

Sistema de cronometragem e classificação de corridas da **ECD Tecnologia**. Funciona no navegador do computador e do celular, e pode ser **instalado no celular como app** (PWA).

Criado a partir do app do 3º Desafio Funcional do Thalison, que continua em `desafio-funcional` sem mudanças.

## O que faz
- **Cadastro de corredores:** nome, sexo, **data de nascimento**, **cidade onde mora** (com atalhos), **equipe/assessoria**, telefone (opcional) e número de peito.
- **Idade mínima** configurável (padrão **16 anos**), calculada **na data da prova**.
- **Largada geral:** um botão dá a largada para todos ao mesmo tempo. Na chegada, digite o **nº de peito** e aperte Enter, ou toque no card do corredor. Tem desfazer, desistência e encerrar prova.
- **Categorias:**
  - Geral, Masculino, Feminino.
  - Por idade, separadas em masculino e feminino: **16 a 29, 30 a 39, 40 a 49, 50 a 59 e 60+**.
  - **Da cidade × De fora** (e cada uma por sexo), conforme a cidade da prova configurada.
- **Resultado:** pódio do 1º ao 5º por categoria, tabela completa, **contagem de corredores por categoria (masc./fem.)**, cópia dos pódios para o WhatsApp.
- **Premiação (padrão de corrida profissional):** o 1º ao 5º do Geral Masculino e do Geral Feminino não entram nas faixas de idade; a faixa começa no próximo colocado (o 6º vira o 1º). O pódio da cidade é à parte e vale para todos da cidade.
- **Classificação por equipe:** ranking pela quantidade de atletas inscritos (empate: mais atletas que concluíram). Aparece no Resultado, no texto do WhatsApp, na folha de pódios, em "Imprimir equipes" e na consulta pública.
- **Impressão para o mural:** "Imprimir pódios", "Imprimir todos" (Geral Masculino e Geral Feminino, todos os atletas) e "Imprimir todos da cidade". A folha sai com o QR Code: o corredor escaneia e vê a classificação no celular, ao vivo.
- **Consulta pública** (`consulta.html`): o corredor procura o nome ou o número e vê o tempo e as posições (geral, no sexo, na categoria, da cidade/de fora). Mostra só nome, número, categoria e tempo: **telefone, nascimento e CEP não aparecem**.
- **Login e equipe:** só entra e-mail liberado pelo administrador. Vários aparelhos ao mesmo tempo, sincronizados ao vivo (Firebase).
- **Modo local:** enquanto o Firebase não estiver configurado, o app roda só no aparelho, sem login, para testar e demonstrar.

## Configurar o Firebase (uma vez por cliente, grátis)
1. https://console.firebase.google.com > **Adicionar projeto** (ex.: `ecd-run-nomedocliente`).
2. **Authentication > E-mail/senha > Ativar.** Em **Configurações > Domínios autorizados**, adicione `du-edu-duarte.github.io`.
3. **Firestore Database > Criar banco** (modo produção, região `southamerica-east1`).
4. **Firestore > Regras:** cole o conteúdo de `firestore.rules` e **Publicar**.
5. **Configurações do projeto > Seus apps > Web (`</>`)**: copie o `firebaseConfig` para `js/firebase-config.js`.
6. Em `js/firebase-config.js`, dê um nome para a corrida em `EVENTO`.

## Estrutura
```
ecd-run/
├── index.html              # app do organizador (prova, cadastro, resultado, config.)
├── consulta.html           # consulta pública do corredor
├── css/style.css           # visual + folha de impressão
├── js/app.js               # cadastro, largada, chegadas, categorias, impressão
├── js/nuvem.js             # login, sincronização e publicação do resultado público
├── js/consulta.js          # lógica da consulta pública
├── js/firebase-config.js   # dados do projeto Firebase do cliente
├── firestore.rules         # regras de segurança
└── sw.js, manifest.webmanifest, assets/   # app instalável
```

## Publicar (GitHub Pages)
Repositório `ecd-run` > Settings > Pages > Branch `main` / root. Link: `https://du-edu-duarte.github.io/ecd-run/`. Consulta: `.../ecd-run/consulta.html`.

## Validade do acesso (licença do cliente)
- Em **Config > Validade do acesso** (só aparece para o dono, `DONO` em `js/firebase-config.js`): botões **+20 dias, +1 mês, +3 meses, +1 ano** ou uma data final. A renovação soma a partir do vencimento atual (se já venceu, a partir de hoje).
- O cliente vê um aviso **7 dias antes** de vencer. Depois do vencimento, o sistema fica **só para consulta**: vê, imprime e copia os resultados, mas não cadastra, não cronometra e não muda configurações. A consulta pública pelo QR Code continua funcionando.
- A trava vale também na nuvem: as regras do Firestore (`firestore.rules`) recusam gravação de quem não é o dono quando `licenca/atual.ateTs` já passou. Sem documento de licença, o acesso é livre.
- Futuro: o pagamento online (Pix/cartão) poderá renovar sozinho, gravando a nova data em `licenca/atual`.
