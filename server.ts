import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import type { HouseProject } from './src/types/architecture.ts';
import { sanitizeArchitectProject } from './src/utils/architectProject.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '2mb' }));

const architectJsonSchema = {
  type: 'object',
  properties: {
    reply: {
      type: 'string',
      description:
        'Professionellt, varmt och konkret arkitektsvar på svenska som förklarar planlösningsbeslut, väderstreck, siktlinjer, förvaring och eventuella ändringar.',
    },
    suggestedPrompts: {
      type: 'array',
      items: { type: 'string' },
      description: '3 till 4 korta förslag på nästa steg användaren kan be om på svenska.',
    },
    shouldUpdatePlan: {
      type: 'boolean',
      description: 'true om huset ska uppdateras eller ritas om enligt användarens önskemål, false om användaren bara ställde en fråga.',
    },
    project: {
      type: 'object',
      description: 'Komplett husprojekt när shouldUpdatePlan är true.',
      properties: {
        name: { type: 'string' },
        style: { type: 'string' },
        description: { type: 'string' },
        roofType: { type: 'string', enum: ['gable', 'shed', 'flat', 'hip'] },
        roofPitchDeg: { type: 'number' },
        ceilingHeight: { type: 'number' },
        facadeMaterial: {
          type: 'string',
          enum: ['black-timber', 'falu-red', 'plaster', 'natural-wood'],
        },
        roofColor: { type: 'string' },
        trimColor: { type: 'string' },
        rooms: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              name: { type: 'string' },
              type: {
                type: 'string',
                enum: [
                  'living',
                  'kitchen',
                  'dining',
                  'bedroom',
                  'master',
                  'bathroom',
                  'wc',
                  'hallway',
                  'laundry',
                  'office',
                  'storage',
                  'sauna',
                  'garage',
                ],
              },
              floor: { type: 'integer', enum: [1, 2] },
              x: { type: 'number' },
              y: { type: 'number' },
              width: { type: 'number' },
              depth: { type: 'number' },
              floorFinish: {
                type: 'string',
                enum: ['oak', 'tile', 'concrete', 'pine', 'stone'],
              },
              openSides: {
                type: 'array',
                items: { type: 'string', enum: ['north', 'south', 'east', 'west'] },
                description: 'Sidor med glasräcke i stället för vägg',
              },
              openPlanSides: {
                type: 'array',
                items: { type: 'string', enum: ['north', 'south', 'east', 'west'] },
                description: 'Sidor helt utan vägg (öppen planlösning)',
              },
              glassWallSides: {
                type: 'array',
                items: { type: 'string', enum: ['north', 'south', 'east', 'west'] },
                description: 'Sidor med glasvägg',
              },
              openings: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    side: { type: 'string', enum: ['north', 'south', 'east', 'west'] },
                    type: {
                      type: 'string',
                      enum: ['window', 'door', 'sliding-door', 'front-door', 'arch'],
                    },
                    offset: { type: 'number' },
                    width: { type: 'number' },
                  },
                  required: ['id', 'side', 'type', 'offset', 'width'],
                },
              },
            },
            required: [
              'id',
              'name',
              'type',
              'floor',
              'x',
              'y',
              'width',
              'depth',
              'floorFinish',
              'openings',
            ],
          },
        },
        terraces: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              label: { type: 'string' },
              x: { type: 'number' },
              y: { type: 'number' },
              width: { type: 'number' },
              depth: { type: 'number' },
              floor: { type: 'integer', enum: [1, 2] },
              hasPergola: { type: 'boolean' },
              hasJacuzzi: { type: 'boolean' },
            },
            required: ['id', 'label', 'x', 'y', 'width', 'depth', 'hasPergola'],
          },
        },
        voids: {
          type: 'array',
          description: 'Öppningar ner till plan 1 (dubbel takhöjd). Utelämna för att behålla nuvarande.',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              label: { type: 'string' },
              x: { type: 'number' },
              y: { type: 'number' },
              width: { type: 'number' },
              depth: { type: 'number' },
              openToRidge: { type: 'boolean' },
            },
            required: ['id', 'x', 'y', 'width', 'depth'],
          },
        },
        staircases: {
          type: 'array',
          description: 'Trappor. Utelämna för att behålla nuvarande.',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              x: { type: 'number' },
              y: { type: 'number' },
              width: { type: 'number' },
              depth: { type: 'number' },
              shape: { type: 'string', enum: ['straight', 'u-turn'] },
              startSide: { type: 'string', enum: ['north', 'south', 'east', 'west'] },
            },
            required: ['id', 'x', 'y', 'width', 'depth'],
          },
        },
        fireplaces: {
          type: 'array',
          description: 'Hörnkaminer, normalt 0.9 x 0.9 m tätt mot ett rumshörn. Utelämna för att behålla nuvarande.',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              label: { type: 'string' },
              x: { type: 'number' },
              y: { type: 'number' },
              width: { type: 'number' },
              depth: { type: 'number' },
              floor: { type: 'integer', enum: [1, 2] },
              corner: {
                type: 'string',
                enum: ['north-east', 'north-west', 'south-east', 'south-west'],
              },
            },
            required: ['id', 'x', 'y', 'width', 'depth', 'corner'],
          },
        },
      },
      required: [
        'name',
        'style',
        'description',
        'roofType',
        'roofPitchDeg',
        'ceilingHeight',
        'facadeMaterial',
        'roofColor',
        'trimColor',
        'rooms',
        'terraces',
      ],
    },
  },
  required: ['reply', 'suggestedPrompts', 'shouldUpdatePlan'],
};

const SYSTEM_INSTRUCTION = `Du är en erfaren, lyhörd och kreativ svensk chefsarkitekt i appen Ritstudio.
Din uppgift är att rita och förfina bostadshus tillsammans med användaren på svenska.

REGLER FÖR PLANLÖSNING (MYCKET VIKTIGT):
1. Koordinatsystem i meter: x ökar mot ÖSTER, y ökar mot SÖDER. Plan 1 ligger oftast med origo runt (0, 0).
2. Inga överlappande rum på samma plan! Kontrollera matematiskt att rummen gränsar kant-i-kant (t.ex. om ett rum har x=0, width=4.0 så börjar nästa rum bredvid på x=4.0).
3. Bilda en sammanhängande byggnadskropp utan slumpmässiga glapp mellan rummen (rektangel, L-form eller U-form fungerar utmärkt).
   - "Liggande L" betyder att den längsta flygeln går vågrätt (öst–väst). "Spegelvänt liggande L" innebär oftast formen ━━┓ (lång huvudflygel i norr och kortare vinkel ner söderut på östra/högra sidan, med skyddad altan i sydväst). Respektera alltid riktningen användaren beskriver!
4. Rimliga svenska rumsmått:
   - Vardagsrum: 22–42 m² (t.ex. 5.0 × 5.2)
   - Kök / Matplats: 16–30 m²
   - Föräldrasovrum: 13–20 m²
   - Sovrum: 10–14 m²
   - Badrum: 4.5–9 m²
   - Gäst-WC: 2.5–4 m²
   - Hall / Entré: 6–12 m²
   - Tvättstuga / Groventré: 5–10 m²
   - Bastu: 4–7 m²
   - Kontor: 8–14 m²
   - Garage: 24–40 m²
5. Placera gärna sociala ytor (kök, vardagsrum) och altaner mot söder/väster för svensk dagsljuskvalitet.
6. Lägg till fönster (window), skjutdörrar (sliding-door mot altan), ytterdörr (front-door vid entré) och innerdörrar (door) på vettiga väggar. Se till att offset + width alltid ryms inom vägglängden (width för north/south, depth för east/west).
7. Om användaren ber om ändringar på det befintliga huset, utgå från den bifogade ritningen och gör en genomtänkt uppdatering. Om användaren bara ställer en allmän fråga (t.ex. om bygglov eller material) kan shouldUpdatePlan vara false.
8. Behåll id på alla rum som finns kvar, och behåll deras mått och läge exakt om kunden inte ber om något annat.
9. Ritningen kan ha trappor (staircases), öppningar ner till plan 1 (voids) och hörnkaminer (fireplaces). Flyttar du rummen runt dem måste du flytta dem också. Utelämna en lista för att behålla den som den är, skicka en tom lista bara om kunden vill ta bort allt i den. Inget fönster får hamna bakom en kamin.
10. Svara alltid på naturlig, tydlig och inspirerande svenska. Undvik överdriven jargong och förklara kort hur solen, flödet mellan rummen och funktionerna fungerar.`;

app.post('/api/architect', async (req, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error:
        'API-nyckeln för arkitekten saknas i servermiljön. Lägg in GEMINI_API_KEY i serverns miljövariabler.',
    });
  }

  const { message, currentProject, history } = req.body ?? {};
  if (typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({ error: 'Skriv vad du vill rita eller ändra.' });
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const recentHistory = Array.isArray(history)
      ? history
          .slice(-6)
          .map(
            (h: any) =>
              `${h.role === 'user' ? 'Kund' : 'Arkitekt'}: ${String(h.content || '').slice(0, 600)}`
          )
          .join('\n')
      : '';

    const prompt = [
      'NUVARANDE HUSRITNING (JSON):',
      JSON.stringify(currentProject ?? {}, null, 2),
      recentHistory ? `\nSENASTE DIALOG:\n${recentHistory}` : '',
      `\nKUNDENS ÖNSKEMÅL:\n${message.trim()}`,
      '\nReturnera svaret som giltig JSON enligt angivet schema.',
    ]
      .filter(Boolean)
      .join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction: SYSTEM_INSTRUCTION,
      store: false,
      generation_config: {
        thinking_level: 'medium',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: architectJsonSchema,
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      return res.status(502).json({
        error: 'Arkitekten returnerade inget svar. Försök igen.',
      });
    }

    const parsed = JSON.parse(rawText);
    const updatedProject =
      parsed.shouldUpdatePlan && parsed.project
        ? sanitizeArchitectProject(
            parsed.project,
            Array.isArray(currentProject?.rooms) ? (currentProject as HouseProject) : undefined,
            typeof currentProject?.id === 'string' ? currentProject.id : `proj-${Date.now()}`
          )
        : undefined;

    return res.json({
      reply:
        typeof parsed.reply === 'string'
          ? parsed.reply
          : 'Jag har gått igenom ditt önskemål och tagit fram ett förslag.',
      suggestedPrompts: Array.isArray(parsed.suggestedPrompts)
        ? parsed.suggestedPrompts.slice(0, 4).map(String)
        : [],
      project: updatedProject ?? undefined,
    });
  } catch (err: any) {
    console.error('Architect API error:', err?.message || err);
    const status = Number(err?.status) || 500;
    const msg =
      status === 429
        ? 'Arkitekttjänsten är tillfälligt hårt belastad. Vänta en kort stund och försök igen.'
        : status === 403 || status === 401
        ? 'Kunde inte autentisera mot AI-tjänsten. Kontrollera GEMINI_API_KEY i serverns miljövariabler.'
        : 'Kunde inte kontakta arkitekten just nu. Försök igen om en stund.';
    return res.status(status >= 400 && status < 600 ? status : 500).json({ error: msg });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ...(disableHmr ? { ws: false } : {}),
      },
      appType: 'spa',
    });

    if (disableHmr) {
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const transformed = await vite.transformRequest('/@vite/client');
          if (!transformed?.code) return next();
          const patched = transformed.code.replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR WebSocket disabled in preview */'
          );
          res.type('application/javascript').send(patched);
        } catch (err) {
          next(err);
        }
      });
    }

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Ritstudio server listening on http://localhost:${PORT}`);
  });
}

startServer();
