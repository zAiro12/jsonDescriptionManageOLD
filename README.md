# JSON Description Manager

<p align="center">
  <strong>Un editor visuale per le proprietà <code>description</code> dei file JSON.</strong>
  <br />
  Importa, organizza, modifica in Markdown e scarica il JSON aggiornato.
</p>

<p align="center">
  <img alt="Vue" src="https://img.shields.io/badge/Vue-3-42b883?logo=vue.js&logoColor=white" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-6-3178c6?logo=typescript&logoColor=white" />
  <img alt="Vite" src="https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white" />
  <img alt="CodeMirror" src="https://img.shields.io/badge/Editor-CodeMirror%206-1f6feb" />
  <img alt="Browser only" src="https://img.shields.io/badge/Execution-Browser--only-6284bb" />
</p>

---

## Versione online e download dell'estensione

- **Web App:** [Apri JSON Description Manager](https://zairo12.github.io/jsonDescriptionManage/)
- **Estensione VS Code:** [Scarica l'ultima versione (.vsix)](https://github.com/zAiro12/jsonDescriptionManage/releases/latest/download/json-description-manager.vsix)
- **Codice sorgente:** [GitHub](https://github.com/zAiro12/jsonDescriptionManage)

La Web App viene pubblicata automaticamente su GitHub Pages a ogni push su `main`. Per abilitarla la prima volta, apri **Settings → Pages** nel repository e seleziona **GitHub Actions** come sorgente di pubblicazione.

L'estensione viene impacchettata e allegata automaticamente a una GitHub Release quando viene pubblicato un tag che inizia con `v`. Per creare una release:

```bash
git tag v0.1.0
git push origin v0.1.0
```

Dopo il completamento del workflow, il file `json-description-manager.vsix` sarà disponibile nel link di download qui sopra. Per installarlo in VS Code, apri la vista **Extensions**, seleziona il menu `...`, scegli **Install from VSIX...** e seleziona il file scaricato.

## Panoramica

**JSON Description Manager** è una single-page application (SPA) realizzata con Vue. È pensata per modificare in modo pratico tutte le proprietà chiamate `description` presenti in un file JSON, anche quando si trovano a livelli profondi di oggetti e array.

L'interfaccia separa la navigazione della struttura dall'area di scrittura: a sinistra trovi l'albero delle descrizioni, a destra l'editor Markdown. Il layout è progettato per restare all'interno della finestra del browser, senza lo scroll dell'intera pagina.

L'applicazione lavora interamente nel browser: il file non viene inviato a un backend.

## Funzionalità

### Importazione e ricerca delle descrizioni

- Importa un file `.json` dal computer.
- Analizza ricorsivamente oggetti e array.
- Individua le proprietà `description` il cui valore è una stringa.
- Ignora le proprietà `description` che non contengono stringhe.
- Mantiene gli altri campi del JSON senza modificarli.

### Navigazione ad albero

- Mostra la gerarchia di oggetti e array che contengono descrizioni.
- Distingue i contenitori dalle singole proprietà `description`.
- Permette di espandere e comprimere i nodi.
- Mostra il numero di descrizioni contenute in ciascun ramo.
- Evidenzia la descrizione selezionata e ne mostra il percorso completo.
- Consente di ridimensionare il pannello laterale trascinando il divisore, come in VS Code.
- Un doppio clic sul divisore ripristina la larghezza predefinita.

### Editor Markdown

L'editor è basato su **CodeMirror 6** e include:

| Strumento | Markdown inserito |
|---|---|
| Titolo 1, 2 e 3 | `#`, `##`, `###` |
| Grassetto | `**testo**` |
| Corsivo | `*testo*` |
| Barrato | `~~testo~~` |
| Codice in linea | `` `codice` `` |
| Elenco puntato | `- elemento` |
| Elenco numerato | `1. elemento` |
| Citazione | `> citazione` |
| Link | `[testo](url)` |
| Blocco codice | blocco delimitato da tre backtick |
| Separatore | `---` |

Sono inoltre disponibili:

- **A capo automatico (soft wrap):** le righe lunghe si adattano alla larghezza dell'editor senza inserire nuovi caratteri nel testo.
- Numerazione delle righe.
- Tema scuro e tema chiaro per l'editor.
- Indicazione del numero di caratteri e righe.
- Anteprima del testo Markdown sorgente della descrizione selezionata.

> La toolbar inserisce sintassi Markdown nel testo. Non applica stili tipografici direttamente al JSON.

### Tema e identità visiva

L'interfaccia riprende la palette Lodestar:

| Colore | HEX | Utilizzo |
|---|---|---|
| Anthracite | `#3c3c3b` | Testi e superfici scure |
| Midnight Blue | `#01468a` | Azioni e interazioni |
| Glaucous | `#6284bb` | Elementi secondari |
| Frost Grey | `#f2f2f2` | Sfondi e testi su tema scuro |
| Gunmetal | `#2a3142` | Superfici e testo scuri |
| Deep Pink | `#ff168e` | Accenti ed evidenziazioni |

Il tema scuro è quello predefinito. È possibile passare al tema chiaro dal comando nella barra superiore.

La tipografia usa Futura PT quando disponibile, con fallback su Aptos e Arial.

### Layout a pagina fissa

- L'applicazione occupa l'altezza della finestra.
- Header e barra delle azioni rimangono visibili.
- La navigazione ha uno scroll indipendente.
- Anche l'editor gestisce il proprio scorrimento.
- Il pannello laterale è ridimensionabile.
- Il layout si adatta anche agli schermi più piccoli.

### Salvataggio automatico locale

Le modifiche vengono salvate automaticamente nel `localStorage` del browser. Al successivo accesso dalla stessa origine vengono ripristinati:

- Il JSON caricato e tutte le descrizioni modificate.
- Il nome del file.
- La descrizione selezionata.
- Il tema attivo.
- La larghezza del pannello laterale.
- Lo stato espanso o compresso delle cartelle.

Nella parte superiore dell'interfaccia è mostrato lo stato del salvataggio.

**Importante:** il salvataggio è locale al browser e all'origine del sito. Non è una copia di backup del file sul disco e non sincronizza i dati tra browser o dispositivi. Cancellando i dati del sito dal browser, il workspace memorizzato può essere perso. Per conservare una copia indipendente, usa **Valida e scarica**.

### Validazione ed esportazione

Quando selezioni **Valida e scarica**, l'applicazione:

1. Serializza il contenuto aggiornato con indentazione.
2. Rilegge il risultato con `JSON.parse`.
3. Se la validazione sintattica riesce, avvia il download.
4. Genera un file con suffisso `-edited.json`.

La validazione verifica la correttezza **sintattica** del JSON. Non esegue controlli su uno schema, su campi obbligatori o su regole specifiche del progetto che ha generato il file.

---

## Installazione

### Requisiti

- Node.js **22.18.0 o superiore nella serie 22**, oppure **24.12.0 o superiore**.
- npm.
- Git (per clonare il repository).

Verifica le versioni installate:

```bash
node --version
npm --version
```

### Clona il repository

```bash
git clone https://github.com/zAiro12/jsonDescriptionManage.git
cd jsonDescriptionManage
```

### Installa le dipendenze

```bash
npm install
```

### Avvia l'ambiente di sviluppo

```bash
npm run dev
```

Vite mostrerà nel terminale l'indirizzo locale da aprire nel browser.

---

## Comandi disponibili

| Comando | Descrizione |
|---|---|
| `npm run dev` | Avvia il server di sviluppo Vite |
| `npm run start` | Alias per avviare Vite |
| `npm run build` | Esegue il controllo dei tipi e crea la build di produzione |
| `npm run build-only` | Crea la build senza eseguire prima il controllo dei tipi |
| `npm run type-check` | Controlla i tipi TypeScript e i componenti Vue |
| `npm run preview` | Serve localmente la build di produzione |
| `npm run lint` | Esegue Oxlint ed ESLint con correzione automatica |
| `npm run format` | Formatta i file nella cartella `src/` |

Per creare e visualizzare la build:

```bash
npm run build
npm run preview
```

---

## Utilizzo

1. Avvia l'applicazione e seleziona **Importa JSON**.
2. Scegli un file JSON dal computer.
3. Esplora la navigazione ad albero e apri le cartelle necessarie.
4. Seleziona una voce `description`.
5. Modifica il contenuto nell'editor. Puoi digitare Markdown oppure utilizzare i pulsanti della toolbar.
6. Le modifiche vengono salvate automaticamente nel browser.
7. Premi **Valida e scarica** per generare il nuovo file JSON.

Puoi cambiare descrizione in qualsiasi momento: le modifiche apportate alle altre voci rimangono nel documento in lavorazione.

---

## Struttura del progetto

```text
jsonDescriptionManage/
├── public/
├── src/
│   ├── App.vue                 # Layout, workspace, editor e gestione JSON
│   ├── DescriptionTreeNode.vue # Nodo ricorsivo della navigazione ad albero
│   ├── main.ts                # Bootstrap dell'applicazione Vue
│   └── style.css              # Stili globali
├── index.html
├── package.json
├── tsconfig.app.json
└── vite.config.ts
```

### Tecnologie principali

- **Vue 3** — interfaccia e stato reattivo.
- **TypeScript** — tipizzazione di dati JSON e componenti.
- **Vite** — sviluppo e build.
- **CodeMirror 6** — editor di testo.
- **`vue-codemirror`** — integrazione di CodeMirror in Vue.
- **`@codemirror/lang-markdown`** — linguaggio Markdown.
- **`@codemirror/view`** — viste, selezioni e a capo automatico dell'editor.
- **`@codemirror/theme-one-dark`** — tema scuro di CodeMirror.
- **`localStorage`** — persistenza del workspace nel browser.

---

## Privacy e dati

- Il JSON viene letto localmente dal browser.
- Non è previsto un backend per caricare o salvare i file.
- Il workspace viene memorizzato nel `localStorage` dell'origine corrente.
- Il download viene generato nel browser tramite un `Blob`.

Evita di usare la persistenza locale come unico archivio per file importanti: esporta periodicamente una copia aggiornata.

---

## Limiti attuali

- Sono modificabili le proprietà chiamate esattamente `description` con valore stringa.
- Non è presente una validazione tramite JSON Schema.
- Non è previsto il salvataggio automatico del file direttamente sul percorso originale del computer: l'output viene scaricato come nuovo file.
- Le preferenze e il workspace non vengono sincronizzati tra dispositivi.
- L'anteprima disponibile nell'editor mostra il sorgente Markdown, non un rendering HTML formattato.

---

## Repository

[github.com/zAiro12/jsonDescriptionManage](https://github.com/zAiro12/jsonDescriptionManage)


---

## Estensione per Visual Studio Code

Il repository include anche una prima implementazione dell'estensione **JSON Description Manager**. Usa la stessa interfaccia Vue della versione browser, ospitata in un Webview, mentre VS Code gestisce il documento JSON aperto.

### Requisiti aggiuntivi

- Visual Studio Code 1.90 o successivo.
- Le dipendenze npm installate nella cartella principale.

### Avvio in modalità sviluppo

```bash
npm install
npm run build:all
```

Apri la cartella del repository in VS Code, vai su **Run and Debug** e avvia **Run JSON Description Manager Extension** (oppure premi `F5`). Nella finestra di sviluppo apri un file JSON e seleziona **JSON Description Manager** come editor.

### Salvataggio

- Le modifiche vengono applicate al documento gestito da VS Code.
- `Ctrl+S` su Windows/Linux e `Cmd+S` su macOS usano il normale salvataggio di VS Code.
- Non viene usato `localStorage`.
- Nell'estensione non sono previsti download o file esportati separati.

La build dell'interfaccia viene generata in `dist/`; il bundle dell'estensione viene generato in `dist-extension/`.
