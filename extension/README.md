# JSON Description Manager for VS Code

L'estensione apre i file `.json` con un editor visuale dedicato, basato sull'interfaccia Vue del progetto.

## Sviluppo

Dalla cartella principale del repository:

```bash
npm install
npm run build:all
```

Apri il repository in VS Code, premi `F5` e scegli un file JSON. Se richiesto, seleziona **JSON Description Manager** dal menu degli editor.

## Comportamento

- Il documento aperto è gestito da VS Code tramite un `CustomTextEditorProvider`.
- Le modifiche dell'interfaccia vengono applicate al documento VS Code.
- `Ctrl+S` / `Cmd+S` usa il normale salvataggio di VS Code.
- Il JSON viene validato prima che le modifiche siano applicate.
- L'estensione non usa `localStorage` e non genera file di esportazione.

La build Vue deve essere presente in `dist/`; il bundle dell'estensione viene generato in `dist-extension/`.
