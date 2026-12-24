import type { ArchitectMessage, HouseProject } from '../types/architecture';
import { FURNISHINGS } from './furnishings';
import { findProblems, sanitizeArchitectProject } from './architectProject';
import { getCapability, type SampleError } from './claudeHost';

export interface ArchitectAnswer {
  reply: string;
  suggestedPrompts: string[];
  project?: HouseProject;
}

const RULES = `Du är en erfaren, lyhörd och kreativ svensk chefsarkitekt i appen Ritstudio.
Din uppgift är att rita och förfina bostadshus tillsammans med kunden på svenska.

REGLER FÖR PLANLÖSNING:
1. Koordinater i meter: x ökar mot ÖSTER, y ökar mot SÖDER. Ett rum täcker x..x+width och y..y+depth.
2. Inga överlappande rum på samma plan. Räkna efter att rummen ligger kant i kant (ett rum med x=0, width=4.0 följs av nästa rum på x=4.0).
3. Bilda en sammanhängande byggnadskropp utan glapp. "Liggande L" betyder att den längsta flygeln går öst–väst. Respektera alltid riktningen kunden beskriver.
4. Rimliga svenska mått: vardagsrum 22–42 m², kök/matplats 16–30, föräldrasovrum 13–20, sovrum 10–14, badrum 4.5–9, gäst-WC 2.5–4, hall 6–12, tvättstuga 5–10, bastu 4–7, kontor 8–14, garage 24–40.
5. Placera gärna sociala ytor och altaner mot söder eller väster om kunden inte vill något annat.
6. En öppnings offset räknas från väggens västra ände (north/south) eller norra ände (east/west). offset + width ska rymmas i vägglängden (width för north/south, depth för east/west).
7. Ändrar du ett befintligt hus: behåll id, mått och läge på allt som kunden inte bett om att ändra. Gör du ett rum större måste grannrummen flyttas eller krympas.
8. Trappor (staircases), öppningar ner till plan 1 (voids), hörnkaminer (fireplaces) tv-väggar (mediaWalls), öppningsbara glasväggar (glassWalls), takfönster (skylights) och takkupor (dormers) ska flyttas med om rummen runt dem flyttas, och trädgården (garden) ska anpassas om huset växer ut över den. Inget fönster får hamna bakom en kamin eller en tv. En terrace på plan 2 får ligga på taket av en utskjutande bottenvåning och blir då balkong.
9. Ställer kunden bara en fråga, t.ex. om bygglov eller material, svarar du utan att ändra ritningen.
10. Svara på naturlig, tydlig och kortfattad svenska.`;

const FORMAT = `SVARSFORMAT: svara med enbart ett JSON-objekt:
{
  "reply": "svar till kunden på svenska",
  "suggestedPrompts": ["3 korta förslag på nästa steg"],
  "mode": "none" | "update" | "new",
  "project": { ... }
}
- "none": bara ett svar, utelämna project.
- "update": ändring av nuvarande hus. Ta BARA med det som ändras. rooms innehåller endast nya eller ändrade rum (hela rummet), och removedRoomIds listar rum som ska bort. Listorna terraces, voids, staircases, fireplaces, mediaWalls, glassWalls, skylights, dormers och solarPanels ersätts i sin helhet om de finns med, annars behålls de.
- "new": ett helt nytt hus. Alla fält ska med.

Fält i project:
name, style, description: text
roofType: "gable" | "shed" | "flat" | "hip"; roofPitchDeg: tal; ceilingHeight: tal
facadeMaterial: "black-timber" | "falu-red" | "plaster" | "natural-wood"; roofColor, trimColor: "#rrggbb"
rooms: [{ id, name, type, floor: 1|2, x, y, width, depth, floorFinish, openSides?, openPlanSides?, glassWallSides?, openings: [{ id, side, type, offset, width, sill?, head?, pocket? }], furniture? }]
  type: living | kitchen | dining | bedroom | master | bathroom | wc | hallway | laundry | office | storage | sauna | garage
  floorFinish: oak | tile | concrete | pine | stone
  side: north | south | east | west. openSides har glasräcke, openPlanSides saknar vägg, glassWallSides har glasvägg.
  openings.type: window | door | pocket-door | sliding-door | front-door | arch. pocket-door är en innerdörr som skjuts in i väggen: pocket "start" är åt väster eller norr, "end" åt öster eller söder, och där behövs fri vägg lika bred som dörren plus 0.05 m. sill och head är ett fönsters under- och överkant i meter över golvet (normalt 0.83 och 2.21), t.ex. 0 och 2.58 för ett fönster från golv till tak
terraces: [{ id, label, floor, x, y, width, depth, hasPergola, hasJacuzzi, furniture? }]
voids: [{ id, label, x, y, width, depth, openToRidge, glazing: "tall"|"windows" }]
staircases: [{ id, x, y, width, depth, shape: "straight"|"u-turn"|"spiral", startSide, firstFlight?: "west"|"east" }], där firstFlight är halvan som första loppet i en u-trappa ligger på. En rak trappa från north eller south kan ha platforms: { turn: "west"|"east", count: 3, depth, tread: 0.45 }, breda plattformar vid foten där trappan svänger in i rummet; lämna golvet fritt där. I stället för platforms kan den ha winders: { turn: "west"|"east", depth }, tre svängda steg i hörnet som tar mindre golv; sätt den andra till null vid byte. floating: true ger svävande steg i väggen, railings: "both" räcken på båda sidor när trappan står fritt. En spiraltrappa (spiral) är ungefär 2.1 x 2.1 m
fireplaces: [{ id, label, floor, x, y, width: 0.9, depth: 0.9, corner: "north-east"|"north-west"|"south-east"|"south-west" }]
mediaWalls: [{ id, label, floor, x, y, length, facing: "north"|"south"|"east"|"west", screenInches, surround, seatDistance }], där x, y är mitten av väggytan som tv:n hänger på och facing är hållet skärmen är vänd mot. surround: true ger högtalare runt soffan, false en väggmonterad soundbar under tv:n.
glassWalls: [{ id, label, x, y, width, facing: "north"|"south", pocket: "west"|"east", pocketWidth, panels }], glaspartier på plan 1 som skjuts in i en väggficka. x, y är glasets västra ände på väggens linje. Fickan ligger i förlängningen av glaset och måste vara bredare än width / panels + 0.1. Ett parti kan delas i två med var sin ficka: låt då 0.24 m stå kvar mellan glasen, där ritas en bärande pelare. Lägg inga andra öppningar på samma väggsträcka.
skylights: [{ id, x, y, width: 0.94, depth: 1.3 }], takfönster sedda uppifrån. De ska ligga helt på ett takfall, inte över nocken.
dormers: [{ id, x, y, width, facing: "north"|"south", pitchDeg: 42 }], takkupor med egen gavel på ett sadeltak där nocken går i öst-västlig riktning. x är framsidans västra ände, y framsidans linje, innanför ytterväggen på den sida den är vänd mot. Taket behöver luta minst cirka 30 grader för att fönstren ska få plats, och takfönster får inte ligga under kupan.
solarPanels: [{ id, x, y, width, depth, portrait? }], ytor med solpaneler på husets tak sedda uppifrån. Varje yta ligger på ett takfall och fylls med paneler på 1.72 x 1.13 m, liggande längs takfoten eller stående med portrait: true. Paneler som hamnar över nock, ränndal, takfönster, takkupa eller skorsten utelämnas. Takfall mot söder ger mest.
shading: { glassWalls, skylights, pergola }, true eller false: utvändiga screens på glasväggarna och på takfönster mot söder, och markis i pergolan.
garden: { x, y, width, depth, areas: [{ id, kind: "deck"|"pool"|"gravel"|"bed"|"paving"|"carport", label?, x, y, width, depth, planting?: "grasses"|"lavender"|"flowers"|"shrubs", facing?: "north"|"south", screen?: "west"|"east", storage?, storageLabel?, storeroom?, garage?, solar? }], fences?: [{ id, x, y, width, depth, gates?: [{ offset, width }] }], furniture? }, tomten runt huset. areas har samma koordinater som rummen och får inte ligga under huset. En carport har infart från sidan facing, spaljévägg på sidan screen och ett rum som är storage meter djupt längst in, till exempel storageLabel "Förråd" eller "Verkstad". storeroom är bredden på ett förråd bredvid verkstaden och garage bredden på ett stängt garage med port, båda längs sidan screen (t.ex. 1.95 och 3.3). solar: true ger solpaneler på hela carportens tak. En pool i ett deck får däcket utskuret runt sig. fences är barnsäkra glasstaket i raka linjer, så antingen width eller depth är 0, och gates är självstängande grindar räknade från västra eller norra änden. En pool ska ha staket runt om, utan något att klättra på närmare än en meter utanför. furniture räknas från tomtens nordvästra hörn. Skicka alla areas om garden är med, annars behålls trädgården. Håll sikten fri från glasväggen till poolen, och se till att träd inte står i hus, pool eller däck.
furniture: [{ kind, x, y, facing: "north"|"south"|"east"|"west", width?, depth?, color?: "#rrggbb" }], möbler och inredning i ett rum eller på en altan. x, y är möbelns mitt räknat från rummets nordvästra hörn, facing är hållet framsidan vetter mot (fotändan på en säng). Utelämna furniture om möbleringen inte ska ändras, annars skickar du rummets hela lista. Ställ inget framför dörrar. Skåp i kök (cabinet, sink, hob, dishwasher, wine-fridge) står under en worktop. hob är bara en spishäll: ugn och mikro finns i oven-tower, ett enda i varje kök.
  kind: ${Object.entries(FURNISHINGS)
    .map(([kind, { label }]) => `${kind} (${label.toLowerCase()})`)
    .join(', ')}`;

const ERRORS: Record<string, string> = {
  not_granted: 'Arkitekten behöver ditt godkännande för att använda Claude. Ladda om sidan och välj Tillåt.',
  rate_limited: 'Din gräns för Claude är nådd just nu. Vänta en stund och försök igen.',
  session_expired: 'Du behöver logga in i Claude igen.',
  sampling_disabled: 'Claude är inte tillgängligt på ditt konto.',
  invalid_json: 'Förslaget blev ofullständigt. Försök igen eller be om en mindre ändring.',
  refused: 'Arkitekten kunde inte svara på det. Prova att formulera om dig.',
};

/** Asks Claude for a reply and, when wanted, a changed drawing. Throws an Error in Swedish. */
export async function askArchitect(
  message: string,
  current: HouseProject,
  history: ArchitectMessage[],
  signal: AbortSignal
): Promise<ArchitectAnswer> {
  const sample = await getCapability('sample');
  if (!sample) {
    throw new Error('Arkitekten fungerar när Ritstudio är öppnad i Claude.');
  }

  const dialog = history
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'Kund' : 'Arkitekt'}: ${m.content.slice(0, 600)}`)
    .join('\n');
  const prompt = [
    RULES,
    FORMAT,
    `NUVARANDE HUSRITNING:\n${JSON.stringify(current)}`,
    dialog && `SENASTE DIALOG:\n${dialog}`,
    `KUNDENS ÖNSKEMÅL:\n${message}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const ask = async (extra: { role: 'user' | 'assistant'; content: string }[] = []) => {
    const raw = await sample.json<Record<string, unknown> | null>(
      [{ role: 'user', content: prompt }, ...extra],
      { modelTier: 'complex', cache: false, signal }
    );
    const project =
      raw && raw.mode !== 'none' && raw.project
        ? sanitizeArchitectProject(raw.project, current, raw.mode === 'update')
        : null;
    return { raw, project, problems: project ? findProblems(project, current) : [] };
  };

  try {
    let answer = await ask();
    if (answer.problems.length > 0) {
      // One chance to correct the drawing, never a loop
      const second = await ask([
        { role: 'assistant', content: JSON.stringify(answer.raw) },
        {
          role: 'user',
          content: `Ritningen har fel:\n${answer.problems.join('\n')}\nRätta dem och skicka hela svaret igen i samma format, räknat från den ursprungliga ritningen.`,
        },
      ]);
      if (second.project && second.problems.length < answer.problems.length) answer = second;
    }
    const { raw, project, problems } = answer;
    const reply =
      typeof raw?.reply === 'string' && raw.reply.trim()
        ? raw.reply.trim()
        : 'Jag har gått igenom ditt önskemål.';
    return {
      reply: problems.length > 0 ? `${reply}\n\n**Att se över:** ${problems.join(' ')}` : reply,
      suggestedPrompts: Array.isArray(raw?.suggestedPrompts)
        ? raw.suggestedPrompts.filter((p): p is string => typeof p === 'string').slice(0, 4)
        : [],
      project: project ?? undefined,
    };
  } catch (err) {
    const { code } = (err ?? {}) as SampleError;
    if (code === 'cancelled') throw err;
    throw new Error(ERRORS[code] ?? 'Kunde inte nå arkitekten just nu. Försök igen om en stund.');
  }
}
