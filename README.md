# VINCARA OS: static demo

Everything here is made up: documents, people and rules. There is no server, database, AI call or login service.

```
npm install
npm run dev
```

Then open http://localhost:5173. For the built site: `npm run build` and `npm run preview`.

- Press a role on the sign-in page. Switch role from the account button in the dock.
- Sample PDFs: `public/demo/pdf/POLICY-COMP.pdf` (Policies) and `public/demo/pdf/CIR-2026-044.pdf` (New analysis).
- "Reset demo" in the account menu returns everything to the start.

Checks: `npm run typecheck`, `npm run lint`, `npm test`, `npm run e2e` (uses the installed Microsoft Edge).
