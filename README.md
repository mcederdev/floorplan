# Ritstudio

Svensk webbapp för att rita och visualisera hus: planritning, 3D-modell, fasader, ytor och en AI-arkitekt som ritar om efter önskemål. Fokus ligger på **Villa Björkhagen**.

## Kom igång

```bash
npm install --no-package-lock
cp .env.example .env   # fyll i GEMINI_API_KEY för AI-arkitekten
npm run dev            # http://localhost:3000
```

Allt utom AI-arkitekten fungerar utan nyckel. Nyckeln läses bara av `server.ts` och skickas aldrig till webbläsaren.

## Kommandon

| Kommando | Gör |
| --- | --- |
| `npm run dev` | Startar servern i utvecklingsläge |
| `npm run lint` | Typkontroll |
| `npm run build` | Bygger klienten till `dist/` |

## Var finns vad

- `src/data/presets.ts`: husen, med Villa Björkhagen först
- `src/utils/geometry.ts`: husets form (ytterväggar, tak, trappor, ytor), delas av alla vyer
- `src/utils/architectProject.ts`: kontrollerar AI-arkitektens svar innan de når ritningen
- `src/components/`: planritning, 3D, fasader, ytor och rumsredigering

Konventioner och husets mått står i [CLAUDE_HANDOFF.md](CLAUDE_HANDOFF.md).
