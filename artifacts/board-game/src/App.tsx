import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import {
  Anchor, Check, ChevronDown, ChevronRight, CircleHelp,
  Dice5, Download, FolderOpen, ImagePlus, Palette, Pencil, Plus, RotateCcw, Settings2, Share2, Ship,
  Minus, Trash2, Trophy, Upload, X,
} from 'lucide-react';

type Player = { id: string; name: string; color: string; pawnImage: string; position: number };
type QuestionCard = { id: string; question: string; image: string };
type BoardPoint = { x: number; y: number };
type Settings = { players: Player[]; questions: QuestionCard[]; boardLength: number; boardPositions: BoardPoint[]; backgroundColor: string; backgroundImage: string; gameTitle: string; gameDescription: string; buttonColor: string };
type GameState = { activePlayerIndex: number; diceValue: number | null; finishedPlayerId: string | null; pendingQuestionId: string | null; pendingMoveFrom: number | null };
type SavedGame = { settings: Settings; game: GameState };
type ShareSnapshot = SavedGame & { version: 1 };

const STORAGE_KEY = 'vecher-vmeste-v1';
const MAX_SHARED_SNAPSHOT_BYTES = 36_000_000;
const pawns = ['#ec3e51', '#268875', '#286bb5'];
const art = [
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 300"><rect width="500" height="300" rx="24" fill="#bdeafa"/><path d="M0 224q65-28 130 0t130 0 130 0 130 0v76H0z" fill="#168fc9"/><path d="M170 143h166v92H170z" fill="#a95124"/><path d="m154 145 98-76 101 76z" fill="#d97b29"/><path d="M213 164h40v71h-40zM275 164h39v35h-39z" fill="#f6d17b"/><path d="M190 143v-49m105 49V83" stroke="#5a3e36" stroke-width="8"/><path d="M196 96q38 6 58 43h-58zM301 89q-31 4-57 39h57z" fill="#fff4cf"/><circle cx="90" cy="72" r="28" fill="#ffdf66"/></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 300"><rect width="500" height="300" rx="24" fill="#ffe8a2"/><path d="M56 239q94-33 188 0t200 0v61H56z" fill="#178fc0"/><path d="M140 225q40-84 83-7 38-91 77-7 40-86 79-4" fill="none" stroke="#de493c" stroke-width="18" stroke-linecap="round"/><circle cx="215" cy="139" r="39" fill="#e74a51"/><circle cx="286" cy="126" r="43" fill="#ecb43c"/><circle cx="354" cy="157" r="34" fill="#6359a5"/><path d="M203 112q-21-24-7-40m88 12q4-25 26-35m54 89q18-23 39-16" fill="none" stroke="#177b94" stroke-width="9" stroke-linecap="round"/></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 300"><rect width="500" height="300" rx="24" fill="#d2f1f7"/><path d="M0 222q65-37 130 0t130 0 130 0 130 0v78H0z" fill="#087db7"/><path d="M55 88q30-34 60 0t60 0m173 24q30-34 60 0t60 0" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round"/><path d="M250 84v130m-4-115q-76-68-110-9 62-18 110 25m8-9q73-69 109-12-61-15-109 29" fill="none" stroke="#344f63" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/><path d="M190 214q60 23 120 0" fill="none" stroke="#f6b331" stroke-width="20"/><circle cx="250" cy="202" r="18" fill="#dd4c49"/></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 300"><rect width="500" height="300" rx="24" fill="#d8f4fb"/><path d="M0 221q65-31 130 0t130 0 130 0 130 0v79H0z" fill="#1488ba"/><path d="M250 83c-27-42-82-11-45 23-54-12-72 50-21 59-33 35-5 77 32 55 10 44 63 46 70 0 43 22 70-20 34-55 53-9 34-71-20-59 37-34-17-65-50-23z" fill="#ef674f"/><circle cx="231" cy="136" r="5" fill="#173e55"/><circle cx="269" cy="136" r="5" fill="#173e55"/><path d="M235 155q15 12 30 0" fill="none" stroke="#173e55" stroke-width="5" stroke-linecap="round"/><path d="M123 80l10 20 22 3-16 15 4 22-20-11-19 11 4-22-16-15 22-3z" fill="#ffc844"/></svg>',
].map((svg) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
const sampleQuestions = [
  'Придумай название для своего пиратского корабля.',
  'Покажи, как одинокий пират делает зарядку.',
  'Назови пять морских жителей.',
  'Ты нашёл карту сокровищ! Покажи, как будешь радоваться кладу.',
  'Изобрази, как разговаривает старый пиратский попугай.',
  'Ты столкнулся с бандой! Прыгай от них на одной ноге.',
  'Станцуй танец пирата на палубе.',
  'Русалки отпустят тебя, если споёшь им песню.',
  'Назови три моря, которые ты знаешь.',
  'Представь себя акулой. Покажи, как она плавает.',
  'Изобрази морское животное — пусть остальные угадают.',
  'Придумай смешное имя для осьминога.',
  'Куда капитан повезёт свою команду? Назови три места.',
  'Покажи танец пиратского племени «Пумпа-ля».',
].map((question, index) => ({ question, image: art[index % art.length] }));

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isBoardPositions(value: unknown, boardLength: number): value is BoardPoint[] {
  return Array.isArray(value) && value.length === boardLength
    && value.every((point) => isRecord(point)
      && typeof point.x === 'number' && Number.isFinite(point.x) && point.x >= 0 && point.x <= 100
      && typeof point.y === 'number' && Number.isFinite(point.y) && point.y >= 0 && point.y <= 100);
}

function isImageValue(value: unknown): value is string {
  return typeof value === 'string'
    && value.length <= 1_700_000
    && (value === '' || value.startsWith('data:image/') || /^https?:\/\//i.test(value));
}

function getButtonTextColor(hex: string): string {
  const match = /^#([\da-f]{6})$/i.exec(hex);
  if (!match) return '#173e58';
  const channels = [0, 2, 4].map((offset) => Number.parseInt(match[1].slice(offset, offset + 2), 16) / 255);
  const linear = channels.map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  const luminance = 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
  return luminance > 0.45 ? '#173e58' : '#fffdf1';
}

function parseShareSnapshot(value: unknown): SavedGame | null {
  if (!isRecord(value) || value.version !== 1 || !isRecord(value.settings) || !isRecord(value.game)) return null;
  const settings = value.settings;
  const game = value.game;
  const gameTitle = settings.gameTitle === undefined ? initialSettings.gameTitle : settings.gameTitle;
  const gameDescription = settings.gameDescription === undefined ? initialSettings.gameDescription : settings.gameDescription;
  const buttonColor = settings.buttonColor === undefined ? initialSettings.buttonColor : settings.buttonColor;
  if (!Array.isArray(settings.players) || settings.players.length !== 3
    || !Array.isArray(settings.questions) || settings.questions.length > 200
    || !Number.isInteger(settings.boardLength) || Number(settings.boardLength) < 12 || Number(settings.boardLength) > 48
    || typeof settings.backgroundColor !== 'string' || !/^#[\da-f]{6}$/i.test(settings.backgroundColor)
    || typeof gameTitle !== 'string' || gameTitle.length > 36
    || typeof gameDescription !== 'string' || gameDescription.length > 100
    || typeof buttonColor !== 'string' || !/^#[\da-f]{6}$/i.test(buttonColor)
    || !isImageValue(settings.backgroundImage)) return null;
  const boardLength = Number(settings.boardLength);
  if (settings.boardPositions !== undefined && !isBoardPositions(settings.boardPositions, boardLength)) return null;
  const boardPositions = isBoardPositions(settings.boardPositions, boardLength)
    ? settings.boardPositions
    : createDefaultBoardPositions(boardLength);
  const players = settings.players;
  if (!players.every((player) => isRecord(player)
    && typeof player.id === 'string' && player.id.length <= 80
    && typeof player.name === 'string' && player.name.length <= 24
    && typeof player.color === 'string' && /^#[\da-f]{6}$/i.test(player.color)
    && isImageValue(player.pawnImage)
    && Number.isInteger(player.position) && Number(player.position) >= 0 && Number(player.position) < boardLength)) return null;
  const questions = settings.questions;
  if (!questions.every((question) => isRecord(question)
    && typeof question.id === 'string' && question.id.length <= 80
    && typeof question.question === 'string' && question.question.length <= 180
    && isImageValue(question.image))) return null;
  const playerIds = new Set(players.map((player) => (player as Record<string, unknown>).id as string));
  const questionIds = new Set(questions.map((question) => (question as Record<string, unknown>).id as string));
  const pendingMoveFrom = game.pendingMoveFrom === undefined ? null : game.pendingMoveFrom;
  if (!Number.isInteger(game.activePlayerIndex) || Number(game.activePlayerIndex) < 0 || Number(game.activePlayerIndex) >= players.length
    || (game.diceValue !== null && (!Number.isInteger(game.diceValue) || Number(game.diceValue) < 1 || Number(game.diceValue) > 6))
    || (pendingMoveFrom !== null && (!Number.isInteger(pendingMoveFrom) || Number(pendingMoveFrom) < 0 || Number(pendingMoveFrom) >= boardLength))
    || (game.finishedPlayerId !== null && (typeof game.finishedPlayerId !== 'string' || !playerIds.has(game.finishedPlayerId)))
    || (game.pendingQuestionId !== null && (typeof game.pendingQuestionId !== 'string' || !questionIds.has(game.pendingQuestionId)))) return null;
  return { settings: { ...settings, boardPositions, gameTitle, gameDescription, buttonColor } as unknown as Settings, game: { ...game, pendingMoveFrom } as unknown as GameState };
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + 0x8000, bytes.length)));
  }
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

async function compressSnapshot(snapshot: ShareSnapshot): Promise<string> {
  const stream = new Blob([JSON.stringify(snapshot)]).stream().pipeThrough(new CompressionStream('gzip'));
  return bytesToBase64Url(new Uint8Array(await new Response(stream).arrayBuffer()));
}

async function decompressSnapshot(encoded: string): Promise<unknown> {
  if (!encoded || encoded.length > 2_000_000) throw new Error('Ссылка слишком длинная.');
  const base64 = encoded.replaceAll('-', '+').replaceAll('_', '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const bytes = Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_SHARED_SNAPSHOT_BYTES) {
      await reader.cancel();
      throw new Error('Сохранение слишком большое.');
    }
    chunks.push(value);
  }
  const result = new Uint8Array(total);
  let offset = 0;
  chunks.forEach((chunk) => { result.set(chunk, offset); offset += chunk.byteLength; });
  return JSON.parse(new TextDecoder().decode(result)) as unknown;
}

const desktopRoutePoints: Array<[number, number]> = [
  [8, 90], [8, 81], [8, 72], [8, 63], [14, 58], [21, 54], [28, 50],
  [35, 46], [38, 38], [43, 29], [48, 22], [53, 29], [48, 37], [54, 43],
  [60, 40], [66, 36], [72, 30], [78, 20], [84, 24], [80, 32], [80, 42],
  [77, 48], [72, 55], [67, 62], [62, 69], [57, 76], [52, 82], [48, 88],
  [55, 92], [63, 92], [71, 92], [79, 92], [87, 90], [95, 81], [95, 72],
  [95, 63], [95, 54], [95, 45], [95, 36], [95, 27], [95, 18], [90, 9],
];
function createDefaultBoardPositions(boardLength: number): BoardPoint[] {
  if (boardLength > desktopRoutePoints.length) {
    const positions = desktopRoutePoints.map(([x, y]) => ({ x, y }));
    while (positions.length < boardLength) {
      const { points, insertedAt } = insertBoardPointAtLongestGap(positions);
      positions.splice(0, positions.length, ...points);
      if (insertedAt < 0) break;
    }
    return positions;
  }
  return Array.from({ length: boardLength }, (_, index) => {
    const progress = (index / Math.max(1, boardLength - 1)) * (desktopRoutePoints.length - 1);
    const startIndex = Math.floor(progress);
    const endIndex = Math.min(startIndex + 1, desktopRoutePoints.length - 1);
    const blend = progress - startIndex;
    const [startX, startY] = desktopRoutePoints[startIndex];
    const [endX, endY] = desktopRoutePoints[endIndex];
    return { x: startX + (endX - startX) * blend, y: startY + (endY - startY) * blend };
  });
}
function insertBoardPointAtLongestGap(points: BoardPoint[]): { points: BoardPoint[]; insertedAt: number } {
  if (points.length < 2) return { points: [...points], insertedAt: -1 };
  let segmentIndex = 0;
  let longest = -1;
  for (let index = 0; index < points.length - 1; index += 1) {
    const dx = (points[index + 1].x - points[index].x) * 0.9;
    const dy = points[index + 1].y - points[index].y;
    const distance = Math.hypot(dx, dy);
    if (distance > longest) {
      longest = distance;
      segmentIndex = index;
    }
  }
  const start = points[segmentIndex];
  const end = points[segmentIndex + 1];
  const result = [...points];
  const insertedAt = segmentIndex + 1;
  result.splice(insertedAt, 0, { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 });
  return { points: result, insertedAt };
}
type BoardResizeStep = { kind: 'insert' | 'remove'; index: number; oldLength: number };
function remapBoardIndex(position: number, steps: BoardResizeStep[]): number {
  let nextPosition = position;
  for (const step of steps) {
    if (step.kind === 'insert') {
      if (nextPosition === step.oldLength - 1) nextPosition = step.oldLength;
      else if (nextPosition >= step.index) nextPosition += 1;
    } else if (nextPosition === step.oldLength - 1) {
      nextPosition = step.oldLength - 2;
    } else if (nextPosition >= step.index) {
      nextPosition = Math.max(0, nextPosition - 1);
    }
  }
  return nextPosition;
}
const blueFieldSpaces = new Set([3, 6, 9, 14, 17, 24, 31, 34]);
const redFieldSpaces = new Set([11, 19, 28, 32]);
const initialSettings: Settings = {
  players: [
    { id: 'p1', name: 'Капитан', color: pawns[0], pawnImage: '', position: 0 },
    { id: 'p2', name: 'Попугай', color: pawns[1], pawnImage: '', position: 0 },
    { id: 'p3', name: 'Юнга', color: pawns[2], pawnImage: '', position: 0 },
  ],
  questions: sampleQuestions.map((item, i) => ({ ...item, id: `q${i + 1}` })),
  boardLength: 42,
  boardPositions: createDefaultBoardPositions(42),
  backgroundColor: '#f4f0e5',
  backgroundImage: '',
  gameTitle: 'Остров сокровищ',
  gameDescription: 'Пиратская игра',
  buttonColor: '#ffd44c',
};
const initialGame: GameState = { activePlayerIndex: 0, diceValue: null, finishedPlayerId: null, pendingQuestionId: null, pendingMoveFrom: null };
const colorChoices = ['#ec3e51', '#268875', '#286bb5', '#f2b52d', '#7655ae', '#e97432', '#234b61'];
const previousQuestionPrompts = [
  'Какой запах сразу напоминает тебе о доме?',
  'Придумай название для вашей семейной команды.',
  'В какое место ты бы отправился на выходные всей семьёй?',
  'Расскажи о маленькой вещи, которая делает день лучше.',
  'Кто в семье лучше всех рассказывает истории?',
  'Назови блюдо, которое обязательно должно быть на празднике.',
];
const previousQuestionImageMarkers = ['%23dbe7d5', '%23efd7bf', '%23d7e3e7', '%23ead8c2', '%23efd7bf', '%23dbe7d5'];

function readSaved(): SavedGame | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    if (!value) return null;
    const parsed = JSON.parse(value) as SavedGame;
    if (!parsed.settings?.players || !parsed.settings.questions || !parsed.game) return null;
    const isPreviousDefault = parsed.settings.boardLength === 24
      && parsed.settings.backgroundColor === '#e6ead9'
      && !parsed.settings.backgroundImage
      && parsed.settings.players.length === 3
      && parsed.settings.players.map((player) => player.name).join('|') === 'Маша|Петя|Бабушка'
      && parsed.settings.players.every((player, index) => !player.pawnImage && player.color === ['#d3634b', '#4d8872', '#547da2'][index])
      && parsed.settings.questions.length === previousQuestionPrompts.length
      && parsed.settings.questions.every((question, index) => question.question === previousQuestionPrompts[index] && question.image.includes(previousQuestionImageMarkers[index]));
    if (isPreviousDefault) {
      return {
        settings: {
          ...initialSettings,
          players: initialSettings.players.map((player, index) => ({
            ...player,
            position: Math.min(parsed.settings.players[index].position, initialSettings.boardLength - 1),
          })),
        },
        game: { ...parsed.game, diceValue: null, finishedPlayerId: null, pendingQuestionId: null, pendingMoveFrom: null },
      };
    }
    const isPreviousPirateDefault = parsed.settings.boardLength === 40
      && parsed.settings.players.length === 3
      && parsed.settings.players.map((player) => player.name).join('|') === 'Капитан|Попугай|Юнга'
      && parsed.settings.questions.length === sampleQuestions.length
      && parsed.settings.questions.every((question, index) => question.question === sampleQuestions[index].question);
    if (isPreviousPirateDefault) {
      return {
        settings: {
          ...parsed.settings,
          boardLength: initialSettings.boardLength,
          boardPositions: createDefaultBoardPositions(initialSettings.boardLength),
          gameTitle: parsed.settings.gameTitle ?? initialSettings.gameTitle,
          gameDescription: parsed.settings.gameDescription ?? initialSettings.gameDescription,
          buttonColor: parsed.settings.buttonColor ?? initialSettings.buttonColor,
          backgroundColor: parsed.settings.backgroundColor === '#159bd1' && !parsed.settings.backgroundImage
            ? initialSettings.backgroundColor
            : parsed.settings.backgroundColor,
        },
        game: { ...parsed.game, finishedPlayerId: null, pendingMoveFrom: null },
      };
    }
    const pendingMoveFrom = Number.isInteger(parsed.game.pendingMoveFrom)
      && parsed.game.pendingMoveFrom! >= 0
      && parsed.game.pendingMoveFrom! < parsed.settings.boardLength
      ? parsed.game.pendingMoveFrom!
      : null;
    const boardPositions = isBoardPositions(parsed.settings.boardPositions, parsed.settings.boardLength)
      ? parsed.settings.boardPositions
      : createDefaultBoardPositions(parsed.settings.boardLength);
    const settings = {
      ...parsed.settings,
      boardPositions,
      gameTitle: typeof parsed.settings.gameTitle === 'string' && parsed.settings.gameTitle.length <= 36 ? parsed.settings.gameTitle : initialSettings.gameTitle,
      gameDescription: typeof parsed.settings.gameDescription === 'string' && parsed.settings.gameDescription.length <= 100 ? parsed.settings.gameDescription : initialSettings.gameDescription,
      buttonColor: typeof parsed.settings.buttonColor === 'string' && /^#[\da-f]{6}$/i.test(parsed.settings.buttonColor) ? parsed.settings.buttonColor : initialSettings.buttonColor,
      ...(parsed.settings.backgroundColor === '#159bd1' && !parsed.settings.backgroundImage
        ? { backgroundColor: initialSettings.backgroundColor }
        : {}),
    };
    return { ...parsed, settings, game: { ...parsed.game, pendingMoveFrom } };
  } catch {
    return null;
  }
}

function makeId() { return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`; }

function fileToData(file: File, onDone: (value: string) => void, onError: (message: string) => void) {
  if (!file.type.startsWith('image/')) { onError('Подойдёт файл изображения: JPG, PNG, WEBP или GIF.'); return; }
  if (file.size > 1_200_000) { onError('Файл слишком большой. Выберите изображение до 1,2 МБ.'); return; }
  const reader = new FileReader();
  reader.onload = () => onDone(String(reader.result));
  reader.onerror = () => onError('Не получилось прочитать файл. Попробуйте другое изображение.');
  reader.readAsDataURL(file);
}

function DieFace({ value, rolling }: { value: number | null; rolling: boolean }) {
  const pips: Record<number, string[]> = {
    1: ['center'], 2: ['top-left', 'bottom-right'], 3: ['top-left', 'center', 'bottom-right'],
    4: ['top-left', 'top-right', 'bottom-left', 'bottom-right'],
    5: ['top-left', 'top-right', 'center', 'bottom-left', 'bottom-right'],
    6: ['top-left', 'top-right', 'middle-left', 'middle-right', 'bottom-left', 'bottom-right'],
  };
  return <div className={`die ${rolling ? 'die-roll' : ''}`} data-testid="die-result" aria-label={value ? `Выпало ${value}` : 'Кубик готов'}>{(pips[value || 5]).map((pip, i) => <i key={`${pip}-${i}`} className={pip} />)}</div>;
}

function Pawn({ player, size = 'normal' }: { player: Player; size?: 'normal' | 'small' }) {
  return <div className={`pawn ${size}`} style={{ '--pawn-color': player.color } as CSSProperties} data-testid={`pawn-${player.id}`}>
    {player.pawnImage ? <img src={player.pawnImage} alt="" /> : <span>{player.name.trim().slice(0, 1).toLocaleUpperCase('ru')}</span>}
  </div>;
}

function App() {
   const [saved, setSaved] = useState<SavedGame | null>(() => readSaved());
  const [readyToSave, setReadyToSave] = useState(false);

    useEffect(() => {
    if (saved) {
      setReadyToSave(true);
      return;
    }
    let cancelled = false;
    fetch(`${import.meta.env.BASE_URL}ostrov-sokrovishch.json`)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error('no default file'))))
      .then((data) => {
        if (cancelled || !data?.settings?.players || !data?.settings?.questions || !data?.game) return;
        const loaded = data as SavedGame;
        setSaved(loaded);
        setSettings(loaded.settings);
        setGame(loaded.game);
      })
      .catch(() => {})
      .finally(() => { if (!cancelled) setReadyToSave(true); });
    return () => { cancelled = true; };
  }, [saved]);


  const [settings, setSettings] = useState<Settings>(saved?.settings ?? initialSettings);
  const [game, setGame] = useState<GameState>(saved?.game ?? initialGame);
  const [editorOpen, setEditorOpen] = useState(false);
  const [layoutEditing, setLayoutEditing] = useState(false);
  const [rolling, setRolling] = useState(false);
  const [storageMessage, setStorageMessage] = useState('');
  const [uploadMessage, setUploadMessage] = useState('');
  const [shareMessage, setShareMessage] = useState('');
  const [shareBusy, setShareBusy] = useState(false);
  const [shareLoading, setShareLoading] = useState(() => typeof window !== 'undefined' && window.location.hash.startsWith('#board='));
  const [draftQuestion, setDraftQuestion] = useState('');
  const [resetConfirm, setResetConfirm] = useState(false);
  const [newCardForm, setNewCardForm] = useState(false);
  const importInputRef = useRef<HTMLInputElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const [dragPreview, setDragPreview] = useState<{ space: number; point: BoardPoint } | null>(null);
  const dragPointerRef = useRef<{ space: number; pointerId: number; bounds: DOMRect; point: BoardPoint } | null>(null);

   useEffect(() => {
    if (shareLoading || !readyToSave) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ settings, game }));
      setStorageMessage('');
    } catch {
      setStorageMessage('Не удалось сохранить изменения. Возможно, хранилище браузера заполнено. Удалите большие изображения и попробуйте снова.');
    }
  }, [settings, game, shareLoading, readyToSave]);


  useEffect(() => {
    document.title = settings.gameTitle || initialSettings.gameTitle;
  }, [settings.gameTitle]);

  useEffect(() => {
    const match = window.location.hash.match(/^#board=(.+)$/);
    if (!match) {
      setShareLoading(false);
      return;
    }
    let cancelled = false;
    const loadSharedGame = async () => {
      try {
        const snapshot = parseShareSnapshot(await decompressSnapshot(match[1]));
        if (!snapshot) throw new Error('Формат сохранения не распознан.');
        if (cancelled) return;
        setSettings(snapshot.settings);
        setGame(snapshot.game);
        setShareMessage('Игра открыта по ссылке и сохранена на этом устройстве.');
      } catch {
        if (!cancelled) setShareMessage('Не удалось открыть сохранение. Проверь ссылку или загрузи файл из редактора.');
      } finally {
        if (!cancelled) {
          window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
          setShareLoading(false);
        }
      }
    };
    void loadSharedGame();
    return () => { cancelled = true; };
  }, []);

  const activePlayer = settings.players[game.activePlayerIndex];
  const pendingCard = settings.questions.find((card) => card.id === game.pendingQuestionId);
  const winner = settings.players.find((player) => player.id === game.finishedPlayerId);
  const trackSpaces = Array.from({ length: settings.boardLength }, (_, index) => index);
  const getMapPosition = (space: number) => dragPreview?.space === space
    ? dragPreview.point
    : settings.boardPositions[space] ?? { x: 50, y: 50 };
  const routePath = trackSpaces.map((space, index) => {
    const { x, y } = getMapPosition(space);
    return `${index === 0 ? 'M' : 'L'}${x} ${y}`;
  }).join(' ');

  const resizeBoard = (requestedLength: number) => {
    const nextLength = Math.max(12, Math.min(48, Math.round(requestedLength)));
    if (nextLength === settings.boardLength) return;
    let currentLength = settings.boardLength;
    let boardPositions = settings.boardPositions.map((point) => ({ ...point }));
    const steps: BoardResizeStep[] = [];
    while (currentLength < nextLength) {
      const inserted = insertBoardPointAtLongestGap(boardPositions);
      boardPositions = inserted.points;
      steps.push({ kind: 'insert', index: inserted.insertedAt, oldLength: currentLength });
      currentLength += 1;
    }
    while (currentLength > nextLength) {
      const index = currentLength - 2;
      boardPositions.splice(index, 1);
      steps.push({ kind: 'remove', index, oldLength: currentLength });
      currentLength -= 1;
    }
    setSettings((current) => ({
      ...current,
      boardLength: nextLength,
      boardPositions,
      players: current.players.map((player) => ({ ...player, position: remapBoardIndex(player.position, steps) })),
    }));
    setGame((current) => ({
      ...current,
      pendingMoveFrom: current.pendingMoveFrom === null ? null : remapBoardIndex(current.pendingMoveFrom, steps),
    }));
  };
  const updateBoardPoint = (space: number, x: number, y: number) => {
    const point = { x: Math.round(Math.max(4, Math.min(96, x)) * 10) / 10, y: Math.round(Math.max(4, Math.min(96, y)) * 10) / 10 };
    setSettings((current) => ({
      ...current,
      boardPositions: current.boardPositions.map((currentPoint, index) => index === space ? point : currentPoint),
    }));
  };
  const startBoardDrag = (event: ReactPointerEvent<HTMLDivElement>, space: number) => {
    if (!layoutEditing || (event.pointerType === 'mouse' && event.button !== 0)) return;
    const bounds = boardRef.current?.getBoundingClientRect();
    if (!bounds) return;
    event.preventDefault();
    event.stopPropagation();
    const point = getMapPosition(space);
    dragPointerRef.current = { space, pointerId: event.pointerId, bounds, point };
    setDragPreview({ space, point });
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const moveBoardDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragPointerRef.current;
    if (!layoutEditing || !drag || drag.pointerId !== event.pointerId) return;
    event.preventDefault();
    const x = ((event.clientX - drag.bounds.left) / drag.bounds.width) * 100;
    const y = ((event.clientY - drag.bounds.top) / drag.bounds.height) * 100;
    const point = { x: Math.round(Math.max(4, Math.min(96, x)) * 10) / 10, y: Math.round(Math.max(4, Math.min(96, y)) * 10) / 10 };
    drag.point = point;
    setDragPreview({ space: drag.space, point });
  };
  const finishBoardDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragPointerRef.current;
    if (drag?.pointerId !== event.pointerId) return;
    dragPointerRef.current = null;
    updateBoardPoint(drag.space, drag.point.x, drag.point.y);
    setDragPreview(null);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };
  const nudgeBoardPoint = (space: number, dx: number, dy: number) => {
    const point = getMapPosition(space);
    updateBoardPoint(space, point.x + dx, point.y + dy);
  };
  const resetBoardLayout = () => setSettings((current) => ({
    ...current,
    boardPositions: createDefaultBoardPositions(current.boardLength),
  }));

  const updatePlayer = (id: string, changes: Partial<Player>) => setSettings((current) => ({
    ...current, players: current.players.map((player) => player.id === id ? { ...player, ...changes } : player),
  }));
  const updateQuestion = (id: string, changes: Partial<QuestionCard>) => setSettings((current) => ({
    ...current, questions: current.questions.map((question) => question.id === id ? { ...question, ...changes } : question),
  }));
  const deleteQuestion = (id: string) => {
    setSettings((current) => ({ ...current, questions: current.questions.filter((question) => question.id !== id) }));
    if (game.pendingQuestionId === id && !game.finishedPlayerId) {
      setGame((current) => ({ ...current, activePlayerIndex: (current.activePlayerIndex + 1) % settings.players.length, diceValue: null, pendingQuestionId: null }));
    } else if (game.pendingQuestionId === id) {
      setGame((current) => ({ ...current, pendingQuestionId: null }));
    }
  };
  const handleFile = (file: File | undefined, done: (value: string) => void) => {
    if (file) fileToData(file, (value) => { setUploadMessage(''); done(value); }, setUploadMessage);
  };
  const downloadSavedGame = () => {
    const snapshot: ShareSnapshot = { version: 1, settings, game };
    const file = new Blob([JSON.stringify(snapshot)], { type: 'application/json' });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'ostrov-sokrovishch.json';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const importSavedGame = async (file?: File) => {
    if (!file) return;
    if (file.size > MAX_SHARED_SNAPSHOT_BYTES) {
      setShareMessage('Файл сохранения слишком большой для загрузки.');
      return;
    }
    try {
      const snapshot = parseShareSnapshot(JSON.parse(await file.text()) as unknown);
      if (!snapshot) throw new Error('Файл имеет неверный формат.');
      setSettings(snapshot.settings);
      setGame(snapshot.game);
      setShareMessage('Игра загружена и сохранится на этом устройстве.');
    } catch {
      setShareMessage('Не удалось загрузить файл. Нужен файл сохранения игры .json.');
    }
  };
  const shareGame = async () => {
    setShareBusy(true);
    setShareMessage('');
    try {
      if (typeof CompressionStream === 'undefined') {
        downloadSavedGame();
        setShareMessage('В этом браузере ссылки с сохранением не поддерживаются — скачала файл игры.');
        return;
      }
      const snapshot: ShareSnapshot = { version: 1, settings, game };
      const encoded = await compressSnapshot(snapshot);
      const link = `${window.location.origin}${window.location.pathname}${window.location.search}#board=${encoded}`;
      if (link.length > 1_500_000) {
        downloadSavedGame();
        setShareMessage('Слишком много изображений для ссылки — скачала файл. На другом устройстве выбери «Загрузить файл» в редакторе.');
        return;
      }
      try {
        await navigator.clipboard.writeText(link);
      } catch {
        const temporaryInput = document.createElement('textarea');
        temporaryInput.value = link;
        temporaryInput.style.position = 'fixed';
        temporaryInput.style.opacity = '0';
        document.body.appendChild(temporaryInput);
        temporaryInput.select();
        const copied = document.execCommand('copy');
        temporaryInput.remove();
        if (!copied) throw new Error('Не удалось скопировать ссылку.');
      }
      setShareMessage('Ссылка скопирована — открой её на другом устройстве.');
    } catch {
      setShareMessage('Не получилось создать ссылку. Скачай файл игры и перенеси его на другое устройство.');
      downloadSavedGame();
    } finally {
      setShareBusy(false);
    }
  };
  const roll = () => {
    if (layoutEditing || rolling || game.pendingQuestionId || game.finishedPlayerId || !activePlayer || settings.questions.length === 0) return;
    setRolling(true);
    window.setTimeout(() => {
      const rollOnce = () => Math.floor(Math.random() * 6) + 1;
      let value = rollOnce();
      let nextPosition = Math.min(activePlayer.position + value, settings.boardLength - 1);
      for (let attempt = 0; attempt < 20; attempt += 1) {
        if (nextPosition >= settings.boardLength - 1) break;
        if (!settings.players.some((player) => player.id !== activePlayer.id && player.position === nextPosition)) break;
        value = rollOnce();
        nextPosition = Math.min(activePlayer.position + value, settings.boardLength - 1);
      }
      if (settings.players.some((player) => player.id !== activePlayer.id && player.position === nextPosition)) nextPosition = activePlayer.position;
      const updatedPlayers = settings.players.map((player) => player.id === activePlayer.id ? { ...player, position: nextPosition } : player);
      const question = settings.questions[nextPosition % settings.questions.length];
      setSettings((current) => ({ ...current, players: updatedPlayers }));
      setGame((current) => ({
        ...current,
        diceValue: value,
        finishedPlayerId: nextPosition >= settings.boardLength - 1 ? activePlayer.id : null,
        pendingQuestionId: question?.id ?? null,
        pendingMoveFrom: activePlayer.position,
      }));
      setRolling(false);
    }, 700);
  };
  const closeQuestion = () => {
    if (game.finishedPlayerId) {
      setGame((current) => ({ ...current, pendingQuestionId: null, pendingMoveFrom: null }));
      return;
    }
    setGame((current) => ({ ...current, activePlayerIndex: (current.activePlayerIndex + 1) % settings.players.length, diceValue: null, pendingQuestionId: null, pendingMoveFrom: null }));
  };
  const skipQuestion = () => {
    if (!game.pendingQuestionId || !activePlayer) return;
    const previousPosition = game.pendingMoveFrom ?? Math.max(0, activePlayer.position - (game.diceValue ?? 0));
    setSettings((current) => ({
      ...current,
      players: current.players.map((player) => player.id === activePlayer.id ? { ...player, position: previousPosition } : player),
    }));
    setGame((current) => ({
      ...current,
      activePlayerIndex: (current.activePlayerIndex + 1) % settings.players.length,
      diceValue: null,
      finishedPlayerId: null,
      pendingQuestionId: null,
      pendingMoveFrom: null,
    }));
  };
  const resetGame = () => {
    setSettings((current) => ({ ...current, players: current.players.map((player) => ({ ...player, position: 0 })) }));
    setGame(initialGame);
    setResetConfirm(false);
    setRolling(false);
  };
  const addQuestion = () => {
    const question = draftQuestion.trim();
    if (!question) return;
    setSettings((current) => ({ ...current, questions: [...current.questions, { id: makeId(), question, image: art[(current.questions.length + 1) % art.length] }] }));
    setDraftQuestion('');
    setNewCardForm(false);
  };

  return <main className="game-shell pirate-app min-h-[100dvh] text-[#173e58]" style={{ '--game-button-color': settings.buttonColor, '--game-button-text': getButtonTextColor(settings.buttonColor) } as CSSProperties} data-testid="game-screen">
    <header className="pirate-header flex w-full items-center justify-between px-3 py-3 sm:px-5">
      <div className="flex items-center gap-3">
        <div className="brand-stamp"><Anchor size={19} strokeWidth={2.2} /></div>
        <div className="brand-copy"><div className="brand-title font-serif text-xl font-semibold leading-none tracking-tight sm:text-2xl" data-testid="text-game-title">{settings.gameTitle || initialSettings.gameTitle}</div><div className="brand-subtitle mt-1 text-[10px] font-bold tracking-[.08em] text-[#8a7965]" data-testid="text-game-description">{settings.gameDescription}</div></div>
      </div>
      <div className="flex items-center gap-2 sm:gap-3">
        <button className="button-secondary desktop-new-game" onClick={() => setResetConfirm(true)} data-testid="button-new-game"><RotateCcw size={16} /> Новая игра</button>
        <button className="button-secondary mobile-new-game" aria-label="Новая игра" onClick={() => setResetConfirm(true)} data-testid="button-new-game-mobile"><RotateCcw size={17} /></button>
        <button className="button-secondary share-game-button" onClick={() => void shareGame()} disabled={shareBusy} aria-label="Поделиться игрой" title="Скопировать ссылку с сохранённой игрой" data-testid="button-share-game"><Share2 size={16} /><span>Поделиться</span></button>
        <button className="button-primary" onClick={() => { setLayoutEditing(false); setEditorOpen(true); }} data-testid="button-open-editor"><Settings2 size={17} /><span className="hidden sm:inline">Настроить игру</span><span className="sm:hidden">Править</span></button>
      </div>
    </header>

    <section className="pirate-stage w-full px-2 pb-2 sm:px-4 sm:pb-3">

      <div className="pirate-board-column">
        <div className="board-frame board-frame-full">
          <div className="board-topline">
            <div className="flex items-center gap-2"><span className="board-pin" /> <span>МАРШРУТ К СОКРОВИЩАМ</span></div>
            <div className="board-topline-actions">
              <span className="board-step-count">{settings.boardLength - 2} ШАГОВ</span>
              <button className={`layout-edit-toggle ${layoutEditing ? 'active' : ''}`} aria-pressed={layoutEditing} onClick={() => setLayoutEditing((current) => !current)} data-testid="button-edit-layout">
                <Pencil size={13} /><span>{layoutEditing ? 'Готово' : 'Двигать клетки'}</span>
              </button>
            </div>
          </div>
          <div ref={boardRef} className={`board-paper map-board ${layoutEditing ? 'layout-editing' : ''}`} style={{ '--board-color': settings.backgroundColor, '--board-image': settings.backgroundImage ? `url("${settings.backgroundImage}")` : 'none', '--map-cell-size': `clamp(32px, calc(4.5vw - ${Math.max(0, settings.boardLength - 42) * 4}px), 64px)`, '--mobile-map-cell-size': `clamp(18px, calc(max(26px, min(7vw, 34px)) - ${Math.max(0, settings.boardLength - 42) * 0.6}px), 34px)` } as CSSProperties} data-testid="game-board">
            <svg className="route-dashes map-route" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d={routePath} vectorEffect="non-scaling-stroke" /></svg>
            {layoutEditing && <div className="layout-edit-hint" role="status"><span>Перетаскивай клетки · сохраняется автоматически</span><button onClick={resetBoardLayout} data-testid="button-reset-layout"><RotateCcw size={12} /> Вернуть маршрут</button></div>}
            {trackSpaces.map((space) => {
              const onSpace = settings.players.filter((player) => player.position === space);
              const start = space === 0;
              const finish = space === settings.boardLength - 1;
              const position = getMapPosition(space);
              const fieldColor = !start && !finish && blueFieldSpaces.has(space) ? 'field-blue' : !start && !finish && redFieldSpaces.has(space) ? 'field-red' : '';
              const spaceName = start ? 'Старт' : finish ? 'Финиш' : `Клетка ${space}`;
              return <div
                className={`track-cell map-cell ${start ? 'start-cell' : ''} ${finish ? 'finish-cell' : ''} ${fieldColor}`}
                style={{ left: `${position.x}%`, top: `${position.y}%` }}
                key={space}
                data-testid={`board-space-${space}`}
                tabIndex={layoutEditing ? 0 : undefined}
                role={layoutEditing ? 'button' : undefined}
                aria-label={layoutEditing ? `${spaceName}. Перетащите или используйте стрелки, чтобы переместить.` : undefined}
                onPointerDown={(event) => startBoardDrag(event, space)}
                onPointerMove={moveBoardDrag}
                onPointerUp={finishBoardDrag}
                onPointerCancel={finishBoardDrag}
                onLostPointerCapture={finishBoardDrag}
                onKeyDown={(event) => {
                  if (!layoutEditing) return;
                  const moves: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
                  const move = moves[event.key];
                  if (move) {
                    event.preventDefault();
                    nudgeBoardPoint(space, move[0], move[1]);
                  }
                }}
              >
                <span className="space-number">{start ? 'СТАРТ' : finish ? 'ФИНИШ' : String(space)}</span>
                <div className="pawn-stack">{onSpace.map((player) => <Pawn key={player.id} player={player} size="small" />)}</div>
              </div>;
            })}
          </div>
        </div>
        <div className="turn-card map-turn-card">
          <div className="turn-player">
            <Pawn player={activePlayer} />
            <div><div className="turn-label">ХОД ИГРОКА</div><div className="turn-name" data-testid="text-active-player">{activePlayer?.name}</div></div>
          </div>
          <div className="turn-progress"><div className="progress-track"><span style={{ width: `${((activePlayer?.position ?? 0) / (settings.boardLength - 1)) * 100}%`, backgroundColor: activePlayer?.color }} /></div><div className="progress-caption"><span>Шаг {activePlayer?.position ?? 0}</span><span>из {settings.boardLength - 1}</span></div></div>
          <div className="turn-action"><DieFace value={game.diceValue} rolling={rolling} /><button className="roll-button" onClick={roll} disabled={layoutEditing || rolling || !!game.pendingQuestionId || !!game.finishedPlayerId || settings.questions.length === 0} data-testid="button-roll-die">{rolling ? 'Бросаем…' : settings.questions.length === 0 ? 'Добавьте вопрос' : 'Бросить кубик'}<span><Dice5 size={17} /></span></button></div>
        </div>
      </div>
      {storageMessage && <div className="feedback error-feedback" role="alert" data-testid="status-storage-error">{storageMessage}</div>}
    </section>

    {shareMessage && <div className="share-toast" role="status" data-testid="status-share-game">{shareMessage}<button onClick={() => setShareMessage('')} aria-label="Закрыть сообщение"><X size={14} /></button></div>}
    {shareLoading && <div className="overlay share-loading-overlay" role="status"><div className="share-loading-card">Открываю сохранённую игру…</div></div>}

    {pendingCard && <div className="overlay" role="presentation">
      <section className="question-modal enter-up" role="dialog" aria-modal="true" aria-labelledby="question-title" data-testid="question-modal">
        <button className="modal-close" onClick={closeQuestion} aria-label="Закрыть вопрос" data-testid="button-close-question"><X size={20} /></button>
        <div className="question-image" style={{ backgroundImage: `url("${pendingCard.image || art[0]}")` }} />
        <div className="question-content">
          <div className="eyebrow"><span className="eyebrow-dot" /> ПИРАТСКОЕ ЗАДАНИЕ ДЛЯ {activePlayer?.name?.toLocaleUpperCase('ru')}</div>
          <h2 id="question-title" className="font-serif text-3xl font-semibold leading-tight sm:text-[2.5rem]" data-testid="text-question">{pendingCard.question}</h2>
          <div className="question-result"><span className="result-number">{game.diceValue}</span><span>клет{game.diceValue === 1 ? 'ку' : 'ок'} вперёд</span>{winner && <span className="winner-mini"><Trophy size={14} /> На финише!</span>}</div>
          <div className="question-actions">
            <button className="button-primary question-next" onClick={closeQuestion} data-testid="button-next-turn">{winner ? 'Ответил — забрать клад!' : 'Ответил — передать ход'} <ChevronRight size={18} /></button>
            <button className="button-secondary question-skip" onClick={skipQuestion} data-testid="button-skip-question"><RotateCcw size={16} /> Не ответил — остаться на месте</button>
          </div>
        </div>
      </section>
    </div>}

    {winner && !game.pendingQuestionId && <div className="overlay" role="presentation">
      <section className="winner-modal enter-up" role="dialog" aria-modal="true" data-testid="winner-modal">
        <div className="winner-medal"><Trophy size={30} /></div><div className="eyebrow justify-center">КЛАД НАЙДЕН</div>
        <h2 className="font-serif text-4xl font-semibold" data-testid="text-winner">{winner.name} первым добрался до сокровищ!</h2>
        <p>Капитанский сундук уже открыт — победа за тобой!</p>
        <div className="winner-actions"><button className="button-primary" onClick={resetGame} data-testid="button-play-again"><RotateCcw size={16} /> Сыграть ещё раз</button><button className="button-secondary" onClick={() => { setGame((current) => ({ ...current, finishedPlayerId: null })); setEditorOpen(true); }} data-testid="button-edit-after-win"><Pencil size={16} /> Изменить игру</button></div>
      </section>
    </div>}

    {resetConfirm && <div className="overlay" role="presentation"><section className="confirm-modal enter-up" role="dialog" aria-modal="true" data-testid="confirm-reset-modal">
      <button className="modal-close" onClick={() => setResetConfirm(false)} aria-label="Закрыть" data-testid="button-cancel-reset"><X size={20} /></button><div className="eyebrow">НОВАЯ ЭКСПЕДИЦИЯ</div><h2 className="font-serif text-3xl font-semibold">Снова в море?</h2><p>Фишки вернутся на старт. Имена, задания и оформление останутся.</p><div className="confirm-actions"><button className="button-secondary" onClick={() => setResetConfirm(false)} data-testid="button-keep-playing">Остаться в игре</button><button className="button-primary" onClick={resetGame} data-testid="button-confirm-reset"><RotateCcw size={16} /> Выйти в море</button></div>
    </section></div>}

    {editorOpen && <div className="editor-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditorOpen(false); }}>
      <section className="editor-panel" role="dialog" aria-modal="true" aria-labelledby="editor-title" data-testid="editor-panel">
        <header className="editor-header"><div><div className="eyebrow"><span className="eyebrow-dot" /> ГОТОВИМ ЭКСПЕДИЦИЮ</div><h2 id="editor-title" className="font-serif text-3xl font-semibold">Настроить игру</h2><p>Команда, задания и карта сокровищ — всё твоё.</p></div><button className="editor-close" onClick={() => setEditorOpen(false)} aria-label="Закрыть редактор" data-testid="button-close-editor"><X size={21} /></button></header>
        <div className="editor-scroll">
          {uploadMessage && <div className="feedback error-feedback" role="alert" data-testid="status-upload-error">{uploadMessage}<button onClick={() => setUploadMessage('')} aria-label="Скрыть сообщение"><X size={14} /></button></div>}
          <section className="editor-section"><div className="section-title"><span className="section-index">01</span><div><h3>Название и оформление</h3><p>Придумай название, описание и цвет основных кнопок.</p></div></div>
            <div className="settings-card game-brand-settings">
              <label className="field-label">Название игры<input value={settings.gameTitle} maxLength={36} onChange={(event) => setSettings((current) => ({ ...current, gameTitle: event.target.value }))} data-testid="input-game-title" /></label>
              <label className="field-label game-description-label">Описание игры<textarea className="game-description-input" value={settings.gameDescription} maxLength={100} rows={2} onChange={(event) => setSettings((current) => ({ ...current, gameDescription: event.target.value }))} data-testid="input-game-description" /></label>
              <div className="field-label">Цвет основных кнопок<div className="background-color-row"><label className="large-color"><input type="color" value={settings.buttonColor} onChange={(event) => setSettings((current) => ({ ...current, buttonColor: event.target.value }))} aria-label="Выбрать цвет основных кнопок" data-testid="input-button-color" /><span style={{ backgroundColor: settings.buttonColor }} /></label><span>Кнопки хода, настройки и ответов</span></div></div>
            </div>
          </section>
          <section className="editor-section"><div className="section-title"><span className="section-index">02</span><div><h3>Игроки и фишки</h3><p>Задай имена, цвета и изображения фишек.</p></div></div>
            <div className="editor-players">{settings.players.map((player, index) => <div className="editor-player" key={player.id} data-testid={`editor-player-${player.id}`}>
              <div className="editor-player-top"><Pawn player={player} /><div className="player-edit-label">ИГРОК {index + 1}</div><button className="clear-image" onClick={() => updatePlayer(player.id, { pawnImage: '' })} disabled={!player.pawnImage} title="Убрать изображение" data-testid={`button-clear-pawn-${player.id}`}><X size={14} /></button></div>
              <label className="field-label">Имя игрока<input value={player.name} maxLength={24} onChange={(event) => updatePlayer(player.id, { name: event.target.value || `Игрок ${index + 1}` })} data-testid={`input-player-name-${player.id}`} /></label>
              <div className="field-label">Цвет фишки<div className="color-options">{colorChoices.map((color) => <button key={color} className={`color-swatch ${player.color === color ? 'selected' : ''}`} style={{ backgroundColor: color }} onClick={() => updatePlayer(player.id, { color })} aria-label={`Выбрать цвет ${color}`} data-testid={`button-color-${player.id}-${color.slice(1)}`}>{player.color === color && <Check size={14} />}</button>)}
                <label className="custom-color" title="Другой цвет"><Palette size={15} /><input type="color" value={player.color} onChange={(event) => updatePlayer(player.id, { color: event.target.value })} aria-label={`Другой цвет фишки ${player.name}`} data-testid={`input-custom-color-${player.id}`} /></label></div></div>
              <label className="upload-line"><ImagePlus size={15} /><span>{player.pawnImage ? 'Заменить фото фишки' : 'Добавить фото фишки'}</span><input type="file" accept="image/*" onChange={(event) => { handleFile(event.target.files?.[0], (image) => updatePlayer(player.id, { pawnImage: image })); event.currentTarget.value = ''; }} data-testid={`input-pawn-image-${player.id}`} /></label>
            </div>)}</div>
          </section>
           <section className="editor-section"><div className="section-title"><span className="section-index">03</span><div><h3>Карта и маршрут</h3><p>Меняй длину пути, двигай клетки и добавляй свой фон.</p></div></div>
             <div className="settings-card"><label className="field-label board-length">Длина маршрута <strong data-testid="text-board-length">{settings.boardLength - 2} шагов</strong><input type="range" min="12" max="48" step="1" value={settings.boardLength} onChange={(event) => resizeBoard(Number(event.target.value))} data-testid="input-board-length" /></label>
               <div className="board-count-actions">
                 <button className="button-secondary" onClick={() => resizeBoard(settings.boardLength - 1)} disabled={settings.boardLength <= 12} data-testid="button-remove-space"><Minus size={14} /> Убрать клетку</button>
                 <span>{settings.boardLength} клеток</span>
                 <button className="button-secondary" onClick={() => resizeBoard(settings.boardLength + 1)} disabled={settings.boardLength >= 48} data-testid="button-add-space"><Plus size={14} /> Добавить клетку</button>
               </div>
               <p className="board-count-note">Новая клетка добавится в самый длинный промежуток; удаляется клетка перед финишем.</p>
              <div className="field-label">Цвет фона<div className="background-color-row"><label className="large-color"><input type="color" value={settings.backgroundColor} onChange={(event) => setSettings((current) => ({ ...current, backgroundColor: event.target.value, backgroundImage: '' }))} data-testid="input-board-color" /><span style={{ backgroundColor: settings.backgroundColor }} /></label><span>Можно заменить своим фоном</span></div></div>
              <label className="upload-box"><Upload size={17} /><span>{settings.backgroundImage ? 'Поменять изображение фона' : 'Добавить свой фон'}</span><small>JPG, PNG, WEBP · до 1,2 МБ</small><input type="file" accept="image/*" onChange={(event) => { handleFile(event.target.files?.[0], (image) => setSettings((current) => ({ ...current, backgroundImage: image }))); event.currentTarget.value = ''; }} data-testid="input-board-image" /></label>
              {settings.backgroundImage && <button className="remove-image" onClick={() => setSettings((current) => ({ ...current, backgroundImage: '' }))} data-testid="button-remove-board-image"><Trash2 size={14} /> Убрать изображение фона</button>}
            </div>
          </section>
           <section className="editor-section"><div className="section-title"><span className="section-index">04</span><div><h3>Карточки заданий</h3><p>Пиратские вопросы и испытания для всей команды.</p></div></div>
            <div className="question-editor-list">{settings.questions.map((card, index) => <article className="question-editor" key={card.id} data-testid={`editor-question-${card.id}`}>
              <div className="question-thumb" style={{ backgroundImage: `url("${card.image || art[index % art.length]}")` }} />
              <div className="question-edit-body"><span className="player-edit-label">КАРТОЧКА {String(index + 1).padStart(2, '0')}</span><textarea value={card.question} rows={2} maxLength={180} onChange={(event) => updateQuestion(card.id, { question: event.target.value })} aria-label={`Текст вопроса ${index + 1}`} data-testid={`input-question-${card.id}`} /><label className="upload-line compact"><ImagePlus size={14} /><span>Поменять картинку</span><input type="file" accept="image/*" onChange={(event) => { handleFile(event.target.files?.[0], (image) => updateQuestion(card.id, { image })); event.currentTarget.value = ''; }} data-testid={`input-question-image-${card.id}`} /></label></div>
              <button className="delete-question" onClick={() => deleteQuestion(card.id)} aria-label={`Удалить вопрос ${index + 1}`} data-testid={`button-delete-question-${card.id}`}><Trash2 size={15} /></button>
            </article>)}</div>
            {newCardForm ? <div className="new-question-form"><textarea placeholder="Напишите свой вопрос…" value={draftQuestion} onChange={(event) => setDraftQuestion(event.target.value)} maxLength={180} autoFocus data-testid="input-new-question" /><div><button className="text-button" onClick={() => { setDraftQuestion(''); setNewCardForm(false); }} data-testid="button-cancel-question">Отмена</button><button className="button-primary compact-button" onClick={addQuestion} disabled={!draftQuestion.trim()} data-testid="button-save-question"><Check size={15} /> Добавить</button></div></div> : <button className="add-question" onClick={() => setNewCardForm(true)} data-testid="button-add-question"><Plus size={16} /> Добавить свой вопрос</button>}
            {settings.questions.length === 0 && <div className="empty-questions"><CircleHelp size={18} /> Добавьте хотя бы один вопрос, чтобы начать играть.</div>}
          </section>
          <div className="save-note share-save-row">
            <span className="save-note-label"><Check size={15} /> Изменения сохраняются на этом устройстве</span>
            <div className="save-file-actions">
              <button className="text-button" onClick={downloadSavedGame} data-testid="button-export-game"><Download size={14} /> Скачать файл</button>
              <button className="text-button" onClick={() => importInputRef.current?.click()} data-testid="button-import-game"><FolderOpen size={14} /> Загрузить файл</button>
              <input ref={importInputRef} className="hidden" type="file" accept=".json,application/json" onChange={(event) => { void importSavedGame(event.currentTarget.files?.[0]); event.currentTarget.value = ''; }} data-testid="input-import-game" />
            </div>
          </div>
        </div>
        <footer className="editor-footer"><span><Ship size={15} /> Корабль готов к плаванию</span><button className="button-primary" onClick={() => setEditorOpen(false)} data-testid="button-done-editing">Готово <ChevronDown size={16} /></button></footer>
      </section>
    </div>}
  </main>;
}

export default App;
