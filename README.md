# Ritstudio

Svensk webbapp för att rita och visualisera hus: planritning, 3D-modell, fasader, ytor och en AI-arkitekt som ritar om efter önskemål. Fokus ligger på **Villa Björkhagen**.

## Kom igång

```bash
npm install --no-package-lock
npm run dev            # http://localhost:3000
```

Appen har inga API-nycklar. AI-arkitekten drivs av Claude och fungerar när appen är öppnad som sida i Claude. Där sparas ritningarna också mellan telefon och dator. Lokalt fungerar allt utom arkitekten, och ritningarna sparas i webbläsaren.

## Kommandon

| Kommando | Gör |
| --- | --- |
| `npm run dev` | Startar servern i utvecklingsläge |
| `npm run lint` | Typkontroll |
| `npm run build` | Bygger klienten till `dist/` |
| `npm run build:page` | Bygger allt till en enda fil, `dist-page/index.html`, för publicering i Claude |

## Var finns vad

- `src/data/presets.ts`: husen, med Villa Björkhagen först
- `src/utils/geometry.ts`: husets form (ytterväggar, tak, trappor, ytor), delas av alla vyer
- `src/utils/architectProject.ts`: kontrollerar AI-arkitektens svar innan de når ritningen
- `src/utils/architect.ts`: instruktionerna till AI-arkitekten
- `src/utils/claudeHost.ts`: det Claude erbjuder sidan (AI, lagring, nedladdning)
- `src/components/`: planritning, 3D, fasader, ytor och rumsredigering

Konventioner och husets mått står i [CLAUDE_HANDOFF.md](CLAUDE_HANDOFF.md).
