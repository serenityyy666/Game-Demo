import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  BookOpen, Check, ChevronDown, ChevronRight, CircleHelp, Dice5, ImagePlus,
  Palette, Pencil, Plus, RotateCcw, Settings2, Sparkles, Trash2, Trophy,
  Upload, X,
} from 'lucide-react';

type Player = { id: string; name: string; color: string; pawnImage: string; position: number };
type QuestionCard = { id: string; question: string; image: string };
type Settings = { players: Player[]; questions: QuestionCard[]; boardLength: number; backgroundColor: string; backgroundImage: string };
type GameState = { activePlayerIndex: number; diceValue: number | null; finishedPlayerId: string | null; pendingQuestionId: string | null };
type SavedGame = { settings: Settings; game: GameState };

const STORAGE_KEY = 'vecher-vmeste-v1';
const pawns = ['#d3634b', '#4d8872', '#547da2'];
const art = [
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 300"><rect width="500" height="300" fill="#dbe7d5"/><circle cx="365" cy="72" r="35" fill="#e7b752"/><path d="M0 230 Q95 140 190 224 T390 190 T560 220 V300 H0" fill="#a9bd91"/><path d="M0 266 Q120 218 240 259 T500 240 V300 H0" fill="#809b78"/><g fill="#fff7df"><path d="M80 154h115v82H80z"/><path d="m68 155 69-49 70 49z"/><path d="M127 191h25v45h-25z"/></g><path d="M268 222q28-64 56 0m-28-44v62" stroke="#607e5a" stroke-width="9" fill="none" stroke-linecap="round"/></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 300"><rect width="500" height="300" fill="#efd7bf"/><circle cx="251" cy="130" r="94" fill="#f4c96b"/><path d="M70 280q48-100 114 0m20 0q50-140 112 0m5 0q39-87 108 0" fill="#9f7659"/><g fill="#fff5df"><circle cx="195" cy="113" r="34"/><circle cx="263" cy="103" r="42"/><circle cx="316" cy="139" r="29"/></g><path d="M208 156q43 44 88 0" fill="none" stroke="#bc7657" stroke-width="8" stroke-linecap="round"/></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 300"><rect width="500" height="300" fill="#d7e3e7"/><path d="M0 214q110-58 220 0t280 0v86H0" fill="#7196a2"/><path d="M0 243q96-37 196 0t304-3v60H0" fill="#547b87"/><circle cx="370" cy="69" r="38" fill="#e8ba6c"/><path d="M80 196l95-97 90 97z" fill="#f1e7d4"/><path d="m193 196 90-118 102 118z" fill="#f9f3e8"/><path d="m173 99 20-2 18 34-18-10z" fill="#c6765b"/></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 300"><rect width="500" height="300" fill="#ead8c2"/><path d="M62 226q33-92 76 0 42-109 86 0 42-80 84 0 41-108 91 0v74H62z" fill="#bd8c67"/><path d="M110 226q23-39 49 0m74 0q23-43 47 0m71 0q21-40 45 0" fill="none" stroke="#fff2dc" stroke-width="8" stroke-linecap="round"/><circle cx="253" cy="89" r="43" fill="#e1aa52"/></svg>',
].map((svg) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
const sampleQuestions = [
  { question: 'Какой запах сразу напоминает тебе о доме?', image: art[0] },
  { question: 'Придумай название для вашей семейной команды.', image: art[1] },
  { question: 'В какое место ты бы отправился на выходные всей семьёй?', image: art[2] },
  { question: 'Расскажи о маленькой вещи, которая делает день лучше.', image: art[3] },
  { question: 'Кто в семье лучше всех рассказывает истории?', image: art[1] },
  { question: 'Назови блюдо, которое обязательно должно быть на празднике.', image: art[0] },
];
const initialSettings: Settings = {
  players: [
    { id: 'p1', name: 'Маша', color: pawns[0], pawnImage: '', position: 0 },
    { id: 'p2', name: 'Петя', color: pawns[1], pawnImage: '', position: 0 },
    { id: 'p3', name: 'Бабушка', color: pawns[2], pawnImage: '', position: 0 },
  ],
  questions: sampleQuestions.map((item, i) => ({ ...item, id: `q${i + 1}` })),
  boardLength: 24,
  backgroundColor: '#e6ead9',
  backgroundImage: '',
};
const initialGame: GameState = { activePlayerIndex: 0, diceValue: null, finishedPlayerId: null, pendingQuestionId: null };
const colorChoices = ['#d3634b', '#4d8872', '#547da2', '#d49a3c', '#956b92', '#dd8c65', '#59665a'];

function readSaved(): SavedGame | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    if (!value) return null;
    const parsed = JSON.parse(value) as SavedGame;
    if (!parsed.settings?.players || !parsed.settings.questions || !parsed.game) return null;
    return parsed;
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
  const saved = useMemo(readSaved, []);
  const [settings, setSettings] = useState<Settings>(saved?.settings ?? initialSettings);
  const [game, setGame] = useState<GameState>(saved?.game ?? initialGame);
  const [editorOpen, setEditorOpen] = useState(false);
  const [rolling, setRolling] = useState(false);
  const [storageMessage, setStorageMessage] = useState('');
  const [uploadMessage, setUploadMessage] = useState('');
  const [draftQuestion, setDraftQuestion] = useState('');
  const [resetConfirm, setResetConfirm] = useState(false);
  const [newCardForm, setNewCardForm] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ settings, game }));
      setStorageMessage('');
    } catch {
      setStorageMessage('Не удалось сохранить изменения. Возможно, хранилище браузера заполнено. Удалите большие изображения и попробуйте снова.');
    }
  }, [settings, game]);

  const activePlayer = settings.players[game.activePlayerIndex];
  const pendingCard = settings.questions.find((card) => card.id === game.pendingQuestionId);
  const winner = settings.players.find((player) => player.id === game.finishedPlayerId);
  const trackSpaces = Array.from({ length: settings.boardLength }, (_, index) => index);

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
  const roll = () => {
    if (rolling || game.pendingQuestionId || game.finishedPlayerId || !activePlayer || settings.questions.length === 0) return;
    setRolling(true);
    window.setTimeout(() => {
      const value = Math.floor(Math.random() * 6) + 1;
      const nextPosition = Math.min(activePlayer.position + value, settings.boardLength - 1);
      const updatedPlayers = settings.players.map((player) => player.id === activePlayer.id ? { ...player, position: nextPosition } : player);
      const question = settings.questions[Math.floor(Math.random() * settings.questions.length)];
      setSettings((current) => ({ ...current, players: updatedPlayers }));
      setGame((current) => ({
        ...current,
        diceValue: value,
        finishedPlayerId: nextPosition >= settings.boardLength - 1 ? activePlayer.id : null,
        pendingQuestionId: question?.id ?? null,
      }));
      setRolling(false);
    }, 700);
  };
  const closeQuestion = () => {
    if (game.finishedPlayerId) {
      setGame((current) => ({ ...current, pendingQuestionId: null }));
      return;
    }
    setGame((current) => ({ ...current, activePlayerIndex: (current.activePlayerIndex + 1) % settings.players.length, diceValue: null, pendingQuestionId: null }));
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

  return <main className="game-shell min-h-[100dvh] text-[#392e24]" data-testid="game-screen">
    <header className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-8 sm:py-6">
      <div className="flex items-center gap-3">
        <div className="brand-stamp"><Sparkles size={18} strokeWidth={2.2} /></div>
        <div><div className="font-serif text-xl font-semibold leading-none tracking-tight sm:text-2xl">Вечер вместе</div><div className="mt-1 text-[10px] font-bold uppercase tracking-[.2em] text-[#8a7965]">семейная игра-ходилка</div></div>
      </div>
      <div className="flex items-center gap-2 sm:gap-3">
        <button className="button-secondary desktop-new-game" onClick={() => setResetConfirm(true)} data-testid="button-new-game"><RotateCcw size={16} /> Новая игра</button>
        <button className="button-secondary mobile-new-game" aria-label="Новая игра" onClick={() => setResetConfirm(true)} data-testid="button-new-game-mobile"><RotateCcw size={17} /></button>
        <button className="button-primary" onClick={() => setEditorOpen(true)} data-testid="button-open-editor"><Settings2 size={17} /><span className="hidden sm:inline">Настроить игру</span><span className="sm:hidden">Править</span></button>
      </div>
    </header>

    <section className="mx-auto max-w-7xl px-4 pb-6 sm:px-8 sm:pb-10">
      <div className="mb-5 flex flex-col justify-between gap-4 md:mb-7 md:flex-row md:items-end">
        <div className="enter-up">
          <div className="eyebrow"><span className="eyebrow-dot" /> ПРАВИЛА ПРОСТЫЕ, ИСТОРИИ — ВАШИ</div>
          <h1 className="mt-3 max-w-2xl font-serif text-[2.35rem] font-semibold leading-[1.05] tracking-[-.045em] sm:text-5xl">Кто первым доберётся<br className="hidden sm:block" /> до <span className="text-[#bd694d]">семейного финала?</span></h1>
          <p className="mt-3 max-w-lg text-sm leading-6 text-[#796d5e] sm:text-base">Бросайте кубик, двигайтесь по дорожке и отвечайте на вопросы, которые сближают.</p>
        </div>
        <div className="howto-strip enter-up" style={{ animationDelay: '100ms' }}>
          <div className="howto-item"><span>01</span><div>Брось<br />кубик</div></div><ChevronRight className="text-[#b5a58e]" size={16} />
          <div className="howto-item"><span>02</span><div>Возьми<br />вопрос</div></div><ChevronRight className="text-[#b5a58e]" size={16} />
          <div className="howto-item"><span>03</span><div>Передай<br />ход</div></div>
        </div>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_310px] lg:gap-7">
        <div className="min-w-0">
          <div className="board-frame">
            <div className="board-topline"><div className="flex items-center gap-2"><span className="board-pin" /> <span>ДОРОЖКА К ВЕЧЕРУ</span></div><div className="text-[10px] font-bold tracking-[.14em] text-[#817967]">{settings.boardLength} ШАГОВ</div></div>
            <div className="board-paper" style={{ '--board-color': settings.backgroundColor, '--board-image': settings.backgroundImage ? `url("${settings.backgroundImage}")` : 'none' } as CSSProperties} data-testid="game-board">
              <div className="track-grid" style={{ '--track-columns': settings.boardLength > 30 ? 8 : 6 } as CSSProperties}>
                {trackSpaces.map((space) => {
                  const onSpace = settings.players.filter((player) => player.position === space);
                  const start = space === 0;
                  const finish = space === settings.boardLength - 1;
                  return <div className={`track-cell ${start ? 'start-cell' : ''} ${finish ? 'finish-cell' : ''}`} key={space} data-testid={`board-space-${space}`}>
                    <span className="space-number">{start ? 'СТАРТ' : finish ? 'ФИНИШ' : String(space).padStart(2, '0')}</span>
                    <div className="pawn-stack">{onSpace.map((player) => <Pawn key={player.id} player={player} size="small" />)}</div>
                    {finish && <Trophy className="finish-icon" size={15} />}
                  </div>;
                })}
              </div>
              <div className="board-note"><Sparkles size={13} /> Здесь ваш маршрут, воспоминания и немного удачи</div>
            </div>
            <div className="board-foot"><span><CircleHelp size={14} /> Финиш — на последней клетке</span><span>СЕЙЧАС ХОДИТ {activePlayer?.name?.toLocaleUpperCase('ru')}</span></div>
          </div>
          <div className="below-board">
            <div className="turn-card">
              <div className="turn-player">
                <Pawn player={activePlayer} />
                <div><div className="turn-label">ХОД ИГРОКА</div><div className="turn-name" data-testid="text-active-player">{activePlayer?.name}</div></div>
              </div>
              <div className="turn-progress"><div className="progress-track"><span style={{ width: `${((activePlayer?.position ?? 0) / (settings.boardLength - 1)) * 100}%`, backgroundColor: activePlayer?.color }} /></div><div className="progress-caption"><span>Шаг {activePlayer?.position ?? 0}</span><span>из {settings.boardLength - 1}</span></div></div>
              <div className="turn-action"><DieFace value={game.diceValue} rolling={rolling} /><button className="roll-button" onClick={roll} disabled={rolling || !!game.pendingQuestionId || !!game.finishedPlayerId || settings.questions.length === 0} data-testid="button-roll-die">{rolling ? 'Бросаем…' : settings.questions.length === 0 ? 'Добавьте вопрос' : 'Бросить кубик'}<span><Dice5 size={17} /></span></button></div>
            </div>
            <div className="mobile-player-list">
              {settings.players.map((player, index) => <div key={player.id} className={`mobile-player ${index === game.activePlayerIndex && !winner ? 'is-active' : ''}`} data-testid={`player-status-${player.id}`}><Pawn player={player} size="small" /><span>{player.name}</span><b>{player.position}</b></div>)}
            </div>
          </div>
        </div>
        <aside className="side-column">
          <div className="player-panel">
            <div className="panel-heading"><div><div className="eyebrow">ЗА ИГРОВЫМ СТОЛОМ</div><h2 className="font-serif text-2xl font-semibold">Игроки</h2></div><span className="player-count">03</span></div>
            <div className="player-list">
              {settings.players.map((player, index) => <div key={player.id} className={`player-row ${index === game.activePlayerIndex && !winner ? 'is-active' : ''}`} data-testid={`player-row-${player.id}`}>
                <Pawn player={player} />
                <div className="min-w-0 flex-1"><div className="flex items-center gap-2"><span className="truncate font-semibold">{player.name}</span>{index === game.activePlayerIndex && !winner && <span className="active-tag">ХОД</span>}</div><div className="player-row-sub">клетка {player.position} из {settings.boardLength - 1}</div></div>
                <div className="player-score">{player.position}<small>шагов</small></div>
              </div>)}
            </div>
            <button className="edit-players" onClick={() => setEditorOpen(true)} data-testid="button-edit-players"><Pencil size={14} /> Знакомые лица за столом</button>
          </div>
          <div className="side-tip"><div className="tip-icon"><BookOpen size={18} /></div><div><strong>Не спешите отвечать</strong><p>Иногда самый интересный ход — это хорошая история.</p></div></div>
          <button className="reset-link" onClick={() => setResetConfirm(true)} data-testid="button-reset-game"><RotateCcw size={14} /> Начать сначала</button>
        </aside>
      </div>
      {storageMessage && <div className="feedback error-feedback" role="alert" data-testid="status-storage-error">{storageMessage}</div>}
    </section>

    {pendingCard && <div className="overlay" role="presentation">
      <section className="question-modal enter-up" role="dialog" aria-modal="true" aria-labelledby="question-title" data-testid="question-modal">
        <button className="modal-close" onClick={closeQuestion} aria-label="Закрыть вопрос" data-testid="button-close-question"><X size={20} /></button>
        <div className="question-image" style={{ backgroundImage: `url("${pendingCard.image || art[0]}")` }} />
        <div className="question-content">
          <div className="eyebrow"><span className="eyebrow-dot" /> ВОПРОС ДЛЯ {activePlayer?.name?.toLocaleUpperCase('ru')}</div>
          <h2 id="question-title" className="font-serif text-3xl font-semibold leading-tight sm:text-[2.5rem]" data-testid="text-question">{pendingCard.question}</h2>
          <div className="question-result"><span className="result-number">{game.diceValue}</span><span>клет{game.diceValue === 1 ? 'ку' : 'ок'} вперёд</span>{winner && <span className="winner-mini"><Trophy size={14} /> На финише!</span>}</div>
          <button className="button-primary question-next" onClick={closeQuestion} data-testid="button-next-turn">{winner ? 'К семейному финалу' : 'Передать ход'} <ChevronRight size={18} /></button>
        </div>
      </section>
    </div>}

    {winner && !game.pendingQuestionId && <div className="overlay" role="presentation">
      <section className="winner-modal enter-up" role="dialog" aria-modal="true" data-testid="winner-modal">
        <div className="winner-medal"><Trophy size={30} /></div><div className="eyebrow justify-center">СЕМЕЙНЫЙ ФИНИШ</div>
        <h2 className="font-serif text-4xl font-semibold" data-testid="text-winner">{winner.name} добрался первым!</h2>
        <p>Самое время выбрать любимую историю вечера.</p>
        <div className="winner-actions"><button className="button-primary" onClick={resetGame} data-testid="button-play-again"><RotateCcw size={16} /> Сыграть ещё раз</button><button className="button-secondary" onClick={() => { setGame((current) => ({ ...current, finishedPlayerId: null })); setEditorOpen(true); }} data-testid="button-edit-after-win"><Pencil size={16} /> Изменить игру</button></div>
      </section>
    </div>}

    {resetConfirm && <div className="overlay" role="presentation"><section className="confirm-modal enter-up" role="dialog" aria-modal="true" data-testid="confirm-reset-modal">
      <button className="modal-close" onClick={() => setResetConfirm(false)} aria-label="Закрыть" data-testid="button-cancel-reset"><X size={20} /></button><div className="eyebrow">НОВАЯ ПАРТИЯ</div><h2 className="font-serif text-3xl font-semibold">Начать с чистого листа?</h2><p>Фишки вернутся на старт. Имена, вопросы и оформление останутся.</p><div className="confirm-actions"><button className="button-secondary" onClick={() => setResetConfirm(false)} data-testid="button-keep-playing">Остаться в игре</button><button className="button-primary" onClick={resetGame} data-testid="button-confirm-reset"><RotateCcw size={16} /> Начать заново</button></div>
    </section></div>}

    {editorOpen && <div className="editor-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditorOpen(false); }}>
      <section className="editor-panel" role="dialog" aria-modal="true" aria-labelledby="editor-title" data-testid="editor-panel">
        <header className="editor-header"><div><div className="eyebrow"><span className="eyebrow-dot" /> ВАШ ВЕЧЕР — ВАШИ ПРАВИЛА</div><h2 id="editor-title" className="font-serif text-3xl font-semibold">Настройка игры</h2><p>Поменяйте детали — всё сохранится в этом браузере.</p></div><button className="editor-close" onClick={() => setEditorOpen(false)} aria-label="Закрыть редактор" data-testid="button-close-editor"><X size={21} /></button></header>
        <div className="editor-scroll">
          {uploadMessage && <div className="feedback error-feedback" role="alert" data-testid="status-upload-error">{uploadMessage}<button onClick={() => setUploadMessage('')} aria-label="Скрыть сообщение"><X size={14} /></button></div>}
          <section className="editor-section"><div className="section-title"><span className="section-index">01</span><div><h3>Игроки</h3><p>Три фишки, три имени и три характера.</p></div></div>
            <div className="editor-players">{settings.players.map((player, index) => <div className="editor-player" key={player.id} data-testid={`editor-player-${player.id}`}>
              <div className="editor-player-top"><Pawn player={player} /><div className="player-edit-label">ИГРОК {index + 1}</div><button className="clear-image" onClick={() => updatePlayer(player.id, { pawnImage: '' })} disabled={!player.pawnImage} title="Убрать изображение" data-testid={`button-clear-pawn-${player.id}`}><X size={14} /></button></div>
              <label className="field-label">Имя игрока<input value={player.name} maxLength={24} onChange={(event) => updatePlayer(player.id, { name: event.target.value || `Игрок ${index + 1}` })} data-testid={`input-player-name-${player.id}`} /></label>
              <div className="field-label">Цвет фишки<div className="color-options">{colorChoices.map((color) => <button key={color} className={`color-swatch ${player.color === color ? 'selected' : ''}`} style={{ backgroundColor: color }} onClick={() => updatePlayer(player.id, { color })} aria-label={`Выбрать цвет ${color}`} data-testid={`button-color-${player.id}-${color.slice(1)}`}>{player.color === color && <Check size={14} />}</button>)}
                <label className="custom-color" title="Другой цвет"><Palette size={15} /><input type="color" value={player.color} onChange={(event) => updatePlayer(player.id, { color: event.target.value })} aria-label={`Другой цвет фишки ${player.name}`} data-testid={`input-custom-color-${player.id}`} /></label></div></div>
              <label className="upload-line"><ImagePlus size={15} /><span>{player.pawnImage ? 'Заменить фото фишки' : 'Добавить фото фишки'}</span><input type="file" accept="image/*" onChange={(event) => { handleFile(event.target.files?.[0], (image) => updatePlayer(player.id, { pawnImage: image })); event.currentTarget.value = ''; }} data-testid={`input-pawn-image-${player.id}`} /></label>
            </div>)}</div>
          </section>
          <section className="editor-section"><div className="section-title"><span className="section-index">02</span><div><h3>Игровое поле</h3><p>Выберите длину и сделайте дорожку своей.</p></div></div>
            <div className="settings-card"><label className="field-label board-length">Длина дорожки <strong data-testid="text-board-length">{settings.boardLength} клеток</strong><input type="range" min="12" max="48" step="1" value={settings.boardLength} onChange={(event) => setSettings((current) => ({ ...current, boardLength: Number(event.target.value), players: current.players.map((player) => ({ ...player, position: Math.min(player.position, Number(event.target.value) - 1) })) }))} data-testid="input-board-length" /></label>
              <div className="field-label">Цвет фона<div className="background-color-row"><label className="large-color"><input type="color" value={settings.backgroundColor} onChange={(event) => setSettings((current) => ({ ...current, backgroundColor: event.target.value, backgroundImage: '' }))} data-testid="input-board-color" /><span style={{ backgroundColor: settings.backgroundColor }} /></label><span>Выберите цвет дорожки</span></div></div>
              <label className="upload-box"><Upload size={17} /><span>{settings.backgroundImage ? 'Поменять изображение фона' : 'Загрузить изображение фона'}</span><small>JPG, PNG, WEBP · до 1,2 МБ</small><input type="file" accept="image/*" onChange={(event) => { handleFile(event.target.files?.[0], (image) => setSettings((current) => ({ ...current, backgroundImage: image }))); event.currentTarget.value = ''; }} data-testid="input-board-image" /></label>
              {settings.backgroundImage && <button className="remove-image" onClick={() => setSettings((current) => ({ ...current, backgroundImage: '' }))} data-testid="button-remove-board-image"><Trash2 size={14} /> Убрать изображение фона</button>}
            </div>
          </section>
          <section className="editor-section"><div className="section-title"><span className="section-index">03</span><div><h3>Карточки вопросов</h3><p>Вопросы для разговоров, которые хочется продолжать.</p></div></div>
            <div className="question-editor-list">{settings.questions.map((card, index) => <article className="question-editor" key={card.id} data-testid={`editor-question-${card.id}`}>
              <div className="question-thumb" style={{ backgroundImage: `url("${card.image || art[index % art.length]}")` }} />
              <div className="question-edit-body"><span className="player-edit-label">КАРТОЧКА {String(index + 1).padStart(2, '0')}</span><textarea value={card.question} rows={2} maxLength={180} onChange={(event) => updateQuestion(card.id, { question: event.target.value })} aria-label={`Текст вопроса ${index + 1}`} data-testid={`input-question-${card.id}`} /><label className="upload-line compact"><ImagePlus size={14} /><span>Поменять картинку</span><input type="file" accept="image/*" onChange={(event) => { handleFile(event.target.files?.[0], (image) => updateQuestion(card.id, { image })); event.currentTarget.value = ''; }} data-testid={`input-question-image-${card.id}`} /></label></div>
              <button className="delete-question" onClick={() => deleteQuestion(card.id)} aria-label={`Удалить вопрос ${index + 1}`} data-testid={`button-delete-question-${card.id}`}><Trash2 size={15} /></button>
            </article>)}</div>
            {newCardForm ? <div className="new-question-form"><textarea placeholder="Напишите свой вопрос…" value={draftQuestion} onChange={(event) => setDraftQuestion(event.target.value)} maxLength={180} autoFocus data-testid="input-new-question" /><div><button className="text-button" onClick={() => { setDraftQuestion(''); setNewCardForm(false); }} data-testid="button-cancel-question">Отмена</button><button className="button-primary compact-button" onClick={addQuestion} disabled={!draftQuestion.trim()} data-testid="button-save-question"><Check size={15} /> Добавить</button></div></div> : <button className="add-question" onClick={() => setNewCardForm(true)} data-testid="button-add-question"><Plus size={16} /> Добавить свой вопрос</button>}
            {settings.questions.length === 0 && <div className="empty-questions"><CircleHelp size={18} /> Добавьте хотя бы один вопрос, чтобы начать играть.</div>}
          </section>
          <div className="save-note"><Check size={15} /> Изменения сохраняются автоматически</div>
        </div>
        <footer className="editor-footer"><span><Sparkles size={15} /> Всё готово к семейному вечеру</span><button className="button-primary" onClick={() => setEditorOpen(false)} data-testid="button-done-editing">Готово <ChevronDown size={16} /></button></footer>
      </section>
    </div>}
  </main>;
}

export default App;
