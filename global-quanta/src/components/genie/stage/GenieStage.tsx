// Sân khấu AI Thần đèn (chunk tải lười). Máy trạng thái + cảnh canvas + khay điều ước + hỏi đáp dẫn đường + khói nói gì + Đèn nhớ.
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type FormEvent, type PointerEvent as RPointerEvent } from "react";
import { AudioLines, BookCheck, BookOpenCheck, NotebookPen, RefreshCcwDot, GraduationCap, MessagesSquare, MessageSquarePlus, Inbox, Sparkles, Volume2, VolumeX, Wind, X, TriangleAlert, Pause, Play } from "lucide-react";
import { EvidenceBadge } from "../../shared/glass";
import { useTabNavigation } from "../../../lib/TabNavigationContext";
import { tabOfSlug } from "../../../lib/mainNav";
import { useAppStore } from "../../../store/useAppStore";
import type { TopbarSnapshot } from "../../../hooks/useTopbar";
import { askGenie, newConversationId, useGenieLedger, useGenieMood } from "../api";
import { InboxPanel } from "./InboxPanel";
import { RulebookPanel } from "./RulebookPanel";
import { ImprovePanel } from "./ImprovePanel";
import { StudyPanel } from "./StudyPanel";
import { initial, isAwake, step, type SmEvent } from "../core/stateMachine";
import { pickQuality, smokeParams, downgrade, type Quality } from "../core/smoke";
import { moodClass, type MoodClass } from "../core/figure";
import { ritualOf } from "../core/rhythm";
import { greeting, moodLine, ddmm, TAGLINE_VI } from "../core/lines";
import type { AskAnswer, GenieState, WishesDoc } from "../core/types";
import { GenieScene, type TickerItem } from "./scene";
import { WishTray } from "./WishTray";
import { LedgerPanel, MoodPanel } from "./panels";
import { Letterbox, LiquidDefs, Subtitle, liquidGlassSupported } from "./cine";
import { morphCard, runTrail, trapTarget, wordTimes } from "./fx";
import { digitText } from "../core/digits";
import { AmbientAudio } from "../core/audio";
import { useMarketFeatures } from "../../../hooks/useMarketFeatures";
import { addTurn, settleTurn, type Turn } from "../core/thread";
import { ChatThread } from "./ChatThread";
import { KnowledgeReview } from "./KnowledgeReview";
import { currentUser } from "../../../services/api";
import { VoiceButton } from "./VoiceButton";
import { heardTickers } from "../core/voice";
import { togglePin, type TickerCard } from "../core/compare";
import { followUps } from "../core/followUps";
import { AuroraCapsule, AuroraGem, AuroraPip, ZaloDock, type ZaloChatStatus } from "./Aurora";
import { readAurora, writeAurora, type AuroraPrefs } from "../core/aurora";
import { createTtsPlayer, TtsError, type TtsPlayer } from "../core/ttsPlayer";
import { speechChunks, speechScript } from "../core/speechScript";
import { fetchGenieTts } from "../ttsApi";
import type { StageFlight } from "../useFlight";

const PREF = "gq:genie:prefs";
// sound = âm thanh nền WebAudio (DA5, K7: MẶC ĐỊNH TẮT), tách với muted (giọng nói).
interface Prefs { muted: boolean; still: boolean; sound: boolean }
const DEF: Prefs = { muted: true, still: false, sound: false };
const readPrefs = (): Prefs => { try { return { ...DEF, ...JSON.parse(localStorage.getItem(PREF) ?? "{}") }; } catch { return { ...DEF }; } };
const prefersReduced = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

function reducer(s: ReturnType<typeof initial>, e: SmEvent) { return step(s, e, Date.now()); }

export default function GenieStage({ onClose, wishes, topbar, flight }: { onClose: () => void; wishes: WishesDoc | null; topbar: TopbarSnapshot | null; flight?: StageFlight }) {
  const [sm, dispatch] = useReducer(reducer, Date.now(), initial);
  const [prefs, setPrefs] = useState<Prefs>(readPrefs);
  const [panel, setPanel] = useState<"wishes" | "mood" | "ledger" | "thread" | "knowledge" | "inbox" | "rulebook" | "improve" | "study">("wishes");
  // A3 (docs/than-den/07): hội thoại + thẻ chỉ khi Gateway báo genieChatV2; tắt / Gateway cũ -> y như main.
  const { genieChatV2: chatV2, genieVoice: voiceOn, brainScholar, brainAssistJournal, brainHarvest, brainFeedback, brainAssistMemory, brainAssistUi, brainInbox, brainSuggest, brainRulebook, brainSelfImprove, brainStudy, journal: journalOn, genieAurora, genieTts, genieFigure } = useMarketFeatures();
  // T-197: Viên kính cực quang (TV VTV + Zalo) — chỉ khi Gateway báo genieAurora; tắt -> sân khấu y như main.
  const [aurora, setAuroraState] = useState<AuroraPrefs>(() => readAurora(typeof localStorage === "undefined" ? null : localStorage));
  const setAurora = useCallback((u: Partial<AuroraPrefs>) => setAuroraState((a) => { const n = { ...a, ...u }; if (u.open === false && n.tv === "theater") n.tv = "off"; if (u.open === true && n.tv === "pip") n.tv = "off"; return n; }), []);
  useEffect(() => { if (genieAurora) writeAurora(typeof localStorage === "undefined" ? null : localStorage, aurora); }, [genieAurora, aurora]);
  const auroraOpen = useRef(false); auroraOpen.current = genieAurora && aurora.open;
  const auroraOn = useRef(false); auroraOn.current = genieAurora;
  const lastAsk = useRef<string | null>(null);
  // T-198: bộ phát giọng Chirp 3: HD (tạo khi cần) + số lượt nói để lượt cũ không ghi đè trạng thái lượt mới.
  const ttsRef = useRef<TtsPlayer | null>(null);
  const sayId = useRef(0);
  // T-197b: khung chat Zalo OA trong trang — chỉ gắn khi người dùng chọn "Chat ngay tại đây"; đóng Thần đèn là gỡ.
  const [zaloChat, setZaloChat] = useState<ZaloChatStatus>("off");
  // Khung chat Zalo rộng 400px (Zalo tự đặt) -> màn hẹp (< 600px, điện thoại) không vừa: chỉ mở ứng dụng Zalo (thử thật 23/12).
  const zaloEmbedOk = !(typeof window !== "undefined" && window.matchMedia?.("(max-width: 599px)").matches);
  // T-120/T-122: mã cuộc hỏi (AI nhớ hội thoại); "Cuộc hỏi mới" đổi mã và xoá lượt trên màn hình.
  const [convId, setConvId] = useState(() => newConversationId());
  // T-106: "Kiến thức chờ duyệt" chỉ khi Gateway bật Người học và đã đăng nhập (Gateway tự chặn người không phải chủ dự án).
  const knowOn = brainScholar && currentUser() != null;
  const inboxOn = brainInbox && currentUser() != null; // T-126: Hộp thư (Gateway kiểm chủ dự án)
  const rulesOn = brainRulebook && currentUser() != null; // T-133: Sổ tay (Gateway kiểm chủ dự án)
  const improveOn = brainSelfImprove && currentUser() != null; // T-134: Tự cải thiện
  const studyOn = brainStudy && currentUser() != null; // T-135: Học
  const [jt, setJt] = useState<(() => string | null) | null>(null);
  useEffect(() => { if (!rulesOn || !journalOn) return; let live = true; void import("../../../services/journalApi").then((m) => { if (live) setJt(() => m.journalTokenForAsk); }); return () => { live = false; }; }, [rulesOn, journalOn]);
  // A4: câu trong ô hỏi đến từ micro -> hiện mã nghe được để xác nhận trước khi bấm Hỏi (R49).
  const [fromVoice, setFromVoice] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const turnSeq = useRef(0);
  // A5 (C9, C11): thẻ ghim để so (tối đa 2, chỉ trong bộ nhớ khi sân khấu mở) + gợi ý hỏi tiếp cho lượt cuối.
  const [pins, setPins] = useState<TickerCard[]>([]);
  const [sub, setSub] = useState<{ text: string; src?: string } | null>(null);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const reduced = prefs.still || prefersReduced();
  const { data: mood } = useGenieMood(true);
  const { data: ledger } = useGenieLedger(panel === "ledger");
  const go = useTabNavigation();
  const focusTicker = useAppStore((s) => s.focusTickerInScanner);
  const canvasRef = useRef<HTMLCanvasElement>(null), sceneRef = useRef<GenieScene | null>(null), inputRef = useRef<HTMLInputElement>(null);
  const [quality, setQuality] = useState<Quality>(() => pickQuality(navigator as never, reduced, window.innerWidth));
  const [noCanvas, setNoCanvas] = useState(false);
  const camRef = useRef<HTMLDivElement>(null), glRef = useRef<HTMLCanvasElement>(null), glLayer = useRef<{ setBloom(on: boolean): void } | null>(null);
  const [renderer, setRenderer] = useState<"webgl" | "2d">("2d");
  const [tier, setTier] = useState<string | null>(null);
  const audioRef = useRef<AmbientAudio | null>(null);
  const ritual = ritualOf(topbar?.sessions?.data?.VN?.phase, new Date());
  const params = useMemo(() => smokeParams(mood ?? null, quality, reduced), [mood, quality, reduced]);
  const greeted = useRef(false);
  const liquid = useMemo(() => !reduced && liquidGlassSupported(), [reduced]);
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => { try { localStorage.setItem(PREF, JSON.stringify(prefs)); } catch { /* bỏ qua */ } }, [prefs]);

  // Vòng đời: triệu hồi khi mở, nhịp TICK cho máy trạng thái.
  useEffect(() => { dispatch({ type: "SUMMON" }); const id = window.setInterval(() => dispatch({ type: "TICK" }), 400); return () => window.clearInterval(id); }, []);
  // Đóng khi về "dormant" SAU KHI đã thức. Trước đây dựa vào cờ "đã chào" — khói offline thì không bao giờ chào nên không đóng được (sửa 16/12).
  const woke = useRef(false);
  useEffect(() => { if (sm.state !== "dormant") woke.current = true; else if (woke.current) onClose(); }, [sm.state, onClose]);
  useEffect(() => { dispatch({ type: "OFFLINE", offline: mood?.state === "offline" }); }, [mood?.state]);
  // T-222 (cờ genieFlight): bấm đèn đổi flight.open -> khép / đánh thức lại sân khấu; sân khấu tự khép (X, Esc, dẫn đường) -> báo cho đường bay.
  const flightOpen = flight?.open, onReturning = flight?.onReturning;
  useEffect(() => { if (flightOpen != null) dispatch({ type: flightOpen ? "SUMMON" : "DISMISS" }); }, [flightOpen]);
  useEffect(() => { if (sm.state === "returning") onReturning?.(); }, [sm.state, onReturning]);

  // Giọng nói trình duyệt vi-VN (Q6), mặc định tắt tiếng; luôn có phụ đề.
  const say = useCallback((text: string, src?: string, state: GenieState = "speaking") => {
    setSub({ text, src });
    dispatch({ type: "SET", state: "speaking", user: true });
    const ms = Math.min(9000, 1200 + text.length * 55);
    // DA4: miệng nhấp theo TỪNG TỪ — sự kiện ranh giới từ của giọng nói; không có (tắt tiếng / giọng không phát sự kiện) -> mốc ước lượng.
    const timers: number[] = [];
    const scene = sceneRef.current;
    const estimate = (total: number, offset = 0) => { if (reduced) return; for (const at of wordTimes(text, total)) timers.push(window.setTimeout(() => sceneRef.current?.pulseMouth(), offset + at)); };
    const done = () => { timers.forEach((id) => window.clearTimeout(id)); scene?.setMouth(0); dispatch({ type: "SET", state: state === "speaking" ? "idle" : state, user: true }); };
    // T-198: giọng Chirp 3: HD qua Gateway (cờ genieTts) — lời soạn cho tai, phát theo đoạn, khẩu hình theo âm lượng thật.
    // Lỗi trước khi kịp phát → giọng trình duyệt như cũ; lỗi giữa chừng → dừng (phụ đề vẫn còn), không đọc lại bằng giọng khác.
    const id = ++sayId.current;
    ttsRef.current?.stop();
    const browser = () => {
      if (!prefs.muted && "speechSynthesis" in window) {
        try {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(text); u.lang = "vi-VN"; u.rate = 0.95; u.pitch = 0.9;
          const v = window.speechSynthesis.getVoices().find((x) => x.lang?.toLowerCase().startsWith("vi")); if (v) u.voice = v;
          let heard = false;
          u.onboundary = (ev) => { if (ev.name === "word" || !ev.name) { heard = true; if (!reduced) sceneRef.current?.pulseMouth(); } };
          timers.push(window.setTimeout(() => { if (!heard) estimate(Math.max(400, ms - 600)); }, 600));
          u.onend = done; u.onerror = done; window.speechSynthesis.speak(u); return;
        } catch { /* trình duyệt không hỗ trợ */ }
      }
      estimate(ms * 0.92);
      window.setTimeout(done, ms);
    };
    if (!prefs.muted && genieTts) {
      const chunks = speechChunks(speechScript(text));
      if (chunks.length) {
        try { window.speechSynthesis?.cancel(); } catch { /* bỏ qua */ }
        const player = (ttsRef.current ??= createTtsPlayer({ fetchAudio: (t, sig) => fetchGenieTts(t, sig) }));
        const fin = () => { if (id === sayId.current) done(); };
        player.speak(chunks, reduced ? undefined : { onLevel: (v) => sceneRef.current?.setMouth(v) })
          .then(fin, (e: unknown) => { if (id !== sayId.current) return; if (e instanceof TtsError && e.played > 0) fin(); else browser(); });
        return;
      }
    }
    browser();
  }, [prefs.muted, reduced, genieTts]);
  useEffect(() => () => { try { window.speechSynthesis?.cancel(); } catch { /* bỏ qua */ } ttsRef.current?.stop(); }, []);
  useEffect(() => { if (prefs.muted) ttsRef.current?.stop(); }, [prefs.muted]);

  // Sau khi thành hình: chào + trao điều ước (nghi thức phiên cho phép).
  useEffect(() => {
    if (sm.state !== "idle" || greeted.current) return;
    greeted.current = true;
    const granting = Boolean(wishes?.wishes.length && ritual.grant);
    say(greeting(wishes), wishes?.date ? `Nguồn: Elite HL phiên ${ddmm(wishes.date)} · ${wishes.label}` : undefined, granting ? "granting" : "idle");
  }, [sm.state, wishes, ritual.grant, say]);

  // Cảnh canvas (fallback 2D thuần nếu không có canvas).
  useEffect(() => {
    const el = canvasRef.current; if (!el) return;
    let scene: GenieScene;
    try { scene = new GenieScene(el, params); } catch { setNoCanvas(true); return; }
    sceneRef.current = scene; scene.setReduced(reduced); scene.setCamera(camRef.current); scene.resize(); scene.start();
    const ro = new ResizeObserver(() => scene.resize()); ro.observe(el);
    const vis = () => (document.hidden ? scene.stop() : scene.start());
    document.addEventListener("visibilitychange", vis);
    const probe = window.setTimeout(() => setQuality((q0) => downgrade(q0, scene.fps)), 2500);
    // DA2: khói WebGL (three.js chunk riêng). Lỗi tải / không có WebGL / mất ngữ cảnh -> giữ hạt Canvas 2D.
    let alive = true;
    const glEl = glRef.current;
    if (glEl) {
      (flight ? flight.settled.then(() => import("./glSmoke")) : import("./glSmoke")).then((m) => {
        if (!alive) return;
        const layer = new m.GlSmoke(glEl, { bloom: quality !== "low" });
        scene.attachLayer(layer); glLayer.current = layer; setRenderer("webgl");
        if (reduced) scene.renderOnce();
      }).catch(() => { /* fallback 2D */ });
    }
    const lostCheck = window.setInterval(() => { if (alive && scene.renderer === "2d") { glLayer.current = null; setRenderer("2d"); } }, 2000);
    return () => { alive = false; window.clearTimeout(probe); window.clearInterval(lostCheck); ro.disconnect(); document.removeEventListener("visibilitychange", vis); scene.dispose(); sceneRef.current = null; glLayer.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { sceneRef.current?.setParams(params); }, [params]);
  const onTint = flight?.onTint;
  useEffect(() => { if (mood) onTint?.({ hue: params.hue, grey: params.grey }); }, [mood, params.hue, params.grey, onTint]);
  useEffect(() => { glLayer.current?.setBloom(quality !== "low"); }, [quality, renderer]);
  useEffect(() => { sceneRef.current?.setState(sm.state); }, [sm.state]);
  // T-229 (cờ genieFigure): thân là nhân vật của đường bay; tắt -> đám mây hạt như main.
  useEffect(() => { sceneRef.current?.setFigure(genieFigure === true); }, [genieFigure, renderer]);
  // T-229 F4: giọng diễn theo độ rộng (Tăng / Đi ngang / Giảm, vùng trễ ±0,03 nhớ lớp trước), ngủ gật ngoài giờ, bậc máy.
  // Chỉ nhân vật (cờ genieFigure) đọc các giá trị này; cờ tắt thì cảnh không dùng tới.
  const breadthV = mood?.inputs?.breadth?.value ?? null, figClass = useRef<MoodClass | null>(null);
  useEffect(() => { const m = moodClass(breadthV, figClass.current); figClass.current = m; sceneRef.current?.setMoodClass(m); }, [breadthV, renderer]);
  useEffect(() => { sceneRef.current?.setClosed(mood?.state === "closed"); }, [mood?.state, renderer]);
  useEffect(() => { sceneRef.current?.setQuality(quality); }, [quality, renderer]);
  // T-229 F5: có đường bay + nhân vật -> nhân vật hiện đúng nhịp hạ cánh (đường bay báo 0..1), không tự mọc từ đèn. Thiếu một trong hai -> như F4.
  const onLand = flight?.onLand;
  useEffect(() => {
    if (!onLand || genieFigure !== true) { sceneRef.current?.setFlightReveal(null); return; }
    sceneRef.current?.setFlightReveal(0); onLand((k) => sceneRef.current?.setFlightReveal(k));
    return () => { onLand(null); sceneRef.current?.setFlightReveal(null); };
  }, [onLand, genieFigure, renderer]);
  // DA5: khói chữ số từ dữ liệu thật (giá đóng cửa các mã điều ước + tiền mặt Elite HL).
  useEffect(() => { sceneRef.current?.setGlyphText(digitText(wishes)); }, [wishes, renderer]);
  // DA5: âm thanh nền — chỉ chạy khi người dùng bật; tắt / đóng sân khấu -> dừng êm.
  useEffect(() => {
    if (!prefs.sound) { audioRef.current?.stop(); audioRef.current = null; return; }
    const a = audioRef.current ?? new AmbientAudio(); audioRef.current = a; a.start();
    return undefined;
  }, [prefs.sound]);
  useEffect(() => () => { audioRef.current?.stop(); audioRef.current = null; }, []);
  useEffect(() => { audioRef.current?.setMood(params.swirl, ritual.flame); }, [params.swirl, ritual.flame, prefs.sound]);
  useEffect(() => {
    const a = audioRef.current; if (!a || reduced) return;
    if (sm.state === "summoning") a.wind(2.5, true); else if (sm.state === "returning") a.wind(1.5, false);
  }, [sm.state, reduced]);
  useEffect(() => { sceneRef.current?.setReduced(reduced); }, [reduced]);
  useEffect(() => { sceneRef.current?.setFlame(ritual.flame); }, [ritual.flame]);
  useEffect(() => { sceneRef.current?.setRitual(ritual.ritual); }, [ritual.ritual]);
  useEffect(() => { sceneRef.current?.setOil(wishes?.cash ?? null); }, [wishes?.cash]);
  useEffect(() => {
    const items: TickerItem[] = [];
    const idx = topbar?.index?.data;
    if (idx && Number.isFinite(idx.value)) items.push({ text: `VN-Index ${idx.value.toLocaleString("vi-VN", { maximumFractionDigits: 2 })} ${(idx.changePct ?? 0) >= 0 ? "+" : ""}${(idx.changePct ?? 0).toFixed(2).replace(".", ",")}%`, tone: (idx.changePct ?? 0) > 0 ? "up" : (idx.changePct ?? 0) < 0 ? "down" : "flat" });
    for (const w of wishes?.wishes ?? []) items.push({ text: `✦ ${w.symbol}`, tone: "info" });
    for (const t of wishes?.baseline ?? []) if (!wishes?.wishes.some((w) => w.symbol === t)) items.push({ text: `${t} · vùng mua`, tone: "info" });
    sceneRef.current?.setTicker(items);
  }, [topbar, wishes]);

  // Esc đóng; con trỏ -> mắt nhìn theo.
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      // T-197: viên kính đang mở -> Esc chỉ thu gọn viên kính; phím V mở/thu gọn (không khi đang gõ).
      if (e.key === "Escape") { e.preventDefault(); if (auroraOpen.current) { setAurora({ open: false }); return; } dispatch({ type: "DISMISS" }); return; }
      if (auroraOn.current && (e.key === "v" || e.key === "V") && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const t = e.target as HTMLElement | null; const tag = t?.tagName;
        if (tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT" && !t?.isContentEditable) { e.preventDefault(); setAurora({ open: !auroraOpen.current }); return; }
      }
      // DA6: hộp thoại modal giữ tiêu điểm bên trong (Tab / Shift+Tab vòng quanh), không lọt ra trang phía sau.
      if (e.key === "Tab") {
        const root = document.querySelector<HTMLElement>('[data-testid="genie-stage"]'); if (!root) return;
        const to = trapTarget(root, document.activeElement, e.shiftKey);
        if (to) { e.preventDefault(); to.focus(); }
      }
    };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [setAurora]);
  useEffect(() => {
    if (flight) { let live = true; void flight.settled.then(() => { if (live) inputRef.current?.focus(); }); return () => { live = false; }; }
    const t = window.setTimeout(() => inputRef.current?.focus(), 300); return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const onPointer = (e: RPointerEvent) => {
    const r = canvasRef.current?.getBoundingClientRect(); if (!r) return;
    sceneRef.current?.setPointer(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
    // Vệt sáng phản chiếu của kính đi theo con trỏ (biến CSS, không render lại React).
    const st = stageRef.current;
    if (st && !reduced) { st.style.setProperty("--gn-mx", `${e.clientX}px`); st.style.setProperty("--gn-my", `${e.clientY}px`); } // toạ độ khung nhìn (nền gắn cố định)
    dispatch({ type: "INPUT" });
    audioRef.current?.resume();
  };

  // Dẫn đường (ý 6): dải khói bay từ đèn tới nút tab, quầng sáng 2 s, rồi về đèn.
  const guide = useCallback((tabSlug?: string, ticker?: string) => {
    const id = tabSlug ? tabOfSlug(tabSlug) : null;
    const target = id ? document.querySelector<HTMLElement>(`[data-tab="${CSS.escape(id)}"]`) : null;
    // Đang đứng đúng tab đích (và không cần mở mã): chỉ khoanh sáng tab, giữ sân khấu để đọc tiếp.
    if (!ticker && tabSlug && new URLSearchParams(window.location.search).get("tab") === tabSlug) {
      if (target) { target.classList.add("genie-target-glow"); window.setTimeout(() => target.classList.remove("genie-target-glow"), 2000); }
      return;
    }
    const finish = () => {
      if (ticker) focusTicker(ticker); else if (id && go) go(id);
      if (target) { target.classList.add("genie-target-glow"); window.setTimeout(() => target.classList.remove("genie-target-glow"), 2000); }
      dispatch({ type: "DISMISS" });
    };
    sceneRef.current?.setPoint(1);
    if (!target || reduced) { window.setTimeout(finish, 700); return; }
    // DA4: vệt khói lưu ảnh rời bàn tay AI Thần đèn, lượn qua màn hình, hạ đúng vào tab đích.
    const r = target.getBoundingClientRect(), to = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    const from = sceneRef.current?.anchor() ?? { x: window.innerWidth - 46, y: window.innerHeight - 46 };
    audioRef.current?.whoosh();
    void runTrail(from, to).then(finish);
  }, [go, focusTicker, reduced]);

  const handle = useCallback((a: AskAnswer) => {
    // C5: Chat v2 bỏ vòng sáng riêng của bậc C — bậc chỉ ghi bằng chữ trong lượt hỏi.
    setTier(a.tier ?? null); sceneRef.current?.setTier(chatV2 ? null : a.tier ?? null);
    const src = a.sources.length ? `Nguồn: ${a.sources.map((s) => `${s.labelVi}${s.asOf ? ` (${ddmm(s.asOf)})` : ""}`).join(" · ")}` : undefined;
    say(a.text, src, a.genieState);
    if (chatV2) return; // C6: không tự chuyển tab / panel; nút trong lượt hỏi làm việc đó khi người dùng bấm.
    if (a.focus?.panel) setPanel(a.focus.panel);
    else if (a.focus?.tab || a.focus?.ticker) window.setTimeout(() => guide(a.focus?.tab, a.focus?.ticker), Math.min(2600, 900 + a.text.length * 20));
  }, [say, guide, chatV2]);

  const submit = async (e?: FormEvent, text?: string) => {
    e?.preventDefault();
    const question = (text ?? q).trim(); if (!question || busy) return;
    lastAsk.current = question;
    setQ(""); setFromVoice(false); setBusy(true); setTier(null); sceneRef.current?.setTier(null); dispatch({ type: "SET", state: "thinking", user: true });
    const id = ++turnSeq.current;
    if (chatV2) { setTurns((l) => addTurn(l, id, question)); setPanel("thread"); }
    try { const a = await askGenie(question, undefined, { withJournal: brainAssistJournal, conversationId: brainAssistMemory ? convId : null }); if (chatV2) setTurns((l) => settleTurn(l, id, { answer: a })); handle(a); }
    catch (err) {
      const msg = err instanceof Error ? err.message : "Tôi chưa trả lời được lúc này.";
      if (chatV2) setTurns((l) => settleTurn(l, id, { error: msg }));
      say(msg, undefined, "idle");
    }
    finally { setBusy(false); }
  };

  // DA4: thẻ điều ước biến hình thành dòng phân tích của mã ở Siêu Quét (bản sao bay tới dòng khi dòng hiện ra).
  const openTicker = (t: string) => {
    const card = document.querySelector<HTMLElement>(`[data-testid="genie-wish-${CSS.escape(t)}"]`);
    if (card && !reduced) morphCard(card, () => document.querySelector<HTMLElement>(`tr[data-ticker="${CSS.escape(t)}"]`), t);
    guide(undefined, t);
  };
  const awake = isAwake(sm.state);
  // Đường bay: thẻ điều ước ở lại tới khi tan thành hạt (cả lúc đảo chiều giữa chừng), không biến mất trước.
  const trayOn = awake || Boolean(flight && greeted.current && (sm.state === "returning" || sm.state === "summoning"));
  // Đóng bảng phụ thì về hội thoại (Chat v2, đã có lượt hỏi) hoặc về khay điều ước như main.
  const home = chatV2 && turns.length ? "thread" : "wishes";
  const lastTurn = turns[turns.length - 1];
  const nextQs = useMemo(() => {
    if (!lastTurn?.answer) return [];
    const tk = lastTurn.cards.find((c) => c.kind === "ticker");
    return followUps(lastTurn.answer, tk?.kind === "ticker" ? tk.ticker : null, turns.map((t) => t.question), wishes);
  }, [lastTurn, turns, wishes]);

  return (
    <div className="genie-overlay q-ui" role="dialog" aria-modal="true" aria-label="AI Thần đèn" data-testid="genie-stage" onPointerMove={onPointer} onPointerDown={() => sceneRef.current?.wake()} onKeyDown={() => sceneRef.current?.wake()} ref={flight?.attach} data-flight={flight ? "on" : undefined}>
      <div ref={stageRef} className={`genie-stage q-glass tw-scope${liquid ? " gn-liquid" : ""}`} data-reduced={reduced} data-state={sm.state} data-tier={chatV2 ? undefined : tier ?? undefined}
        data-chat={chatV2 ? "v2" : undefined} data-compact={chatV2 && turns.length > 0 ? "true" : undefined} data-aurora={genieAurora ? "on" : undefined}>
        {genieAurora && <AuroraGem open={aurora.open} live={aurora.tv !== "off"} onToggle={() => setAurora({ open: !aurora.open })} />}
        {liquid && <LiquidDefs />}
        {!reduced && <div className="gn-spec" aria-hidden />}
        <div className="genie-head">
          <Sparkles aria-hidden size={16} />
          <span className="genie-title">AI Thần đèn</span>
          <span className="genie-tagline">{TAGLINE_VI}</span>
          <span className="sp" />
          {chatV2 && brainAssistMemory && turns.length > 0 && <button type="button" className="genie-btn" onClick={() => { setTurns([]); setConvId(newConversationId()); setPanel("wishes"); }} data-testid="genie-new-conv" title="Bắt đầu cuộc hỏi mới: AI quên các lượt trước"><MessageSquarePlus aria-hidden /><span className="gb-label">Cuộc hỏi mới</span></button>}
          {chatV2 && turns.length > 0 && <button type="button" className="genie-btn" aria-pressed={panel === "thread"} onClick={() => setPanel("thread")} data-testid="genie-thread-btn"><MessagesSquare aria-hidden /><span className="gb-label">Hội thoại</span></button>}
          <button type="button" className="genie-btn" aria-pressed={panel === "mood"} onClick={() => setPanel(panel === "mood" ? home : "mood")} data-testid="genie-mood-btn"><Wind aria-hidden /><span className="gb-label">Khói nói gì?</span></button>
          <button type="button" className="genie-btn" aria-pressed={panel === "ledger"} onClick={() => setPanel(panel === "ledger" ? home : "ledger")} data-testid="genie-ledger-btn"><BookCheck aria-hidden /><span className="gb-label">Đèn nhớ</span></button>
          {inboxOn && <button type="button" className="genie-btn" aria-pressed={panel === "inbox"} onClick={() => setPanel(panel === "inbox" ? home : "inbox")} data-testid="genie-inbox-btn"><Inbox aria-hidden /><span className="gb-label">Hộp thư</span></button>}
          {studyOn && <button type="button" className="genie-btn" aria-pressed={panel === "study"} onClick={() => setPanel(panel === "study" ? home : "study")} data-testid="genie-study-btn"><BookOpenCheck aria-hidden /><span className="gb-label">Học</span></button>}
          {improveOn && <button type="button" className="genie-btn" aria-pressed={panel === "improve"} onClick={() => setPanel(panel === "improve" ? home : "improve")} data-testid="genie-improve-btn"><RefreshCcwDot aria-hidden /><span className="gb-label">Tự cải thiện</span></button>}
          {rulesOn && <button type="button" className="genie-btn" aria-pressed={panel === "rulebook"} onClick={() => setPanel(panel === "rulebook" ? home : "rulebook")} data-testid="genie-rulebook-btn"><NotebookPen aria-hidden /><span className="gb-label">Sổ tay</span></button>}
          {knowOn && <button type="button" className="genie-btn" aria-pressed={panel === "knowledge"} onClick={() => setPanel(panel === "knowledge" ? home : "knowledge")} data-testid="genie-knowledge-btn"><GraduationCap aria-hidden /><span className="gb-label">Kiến thức chờ duyệt</span></button>}
          <button type="button" className="genie-btn" aria-pressed={!prefs.muted} onClick={() => setPrefs((p) => ({ ...p, muted: !p.muted }))} aria-label={prefs.muted ? "Bật tiếng" : "Tắt tiếng"}>{prefs.muted ? <VolumeX aria-hidden /> : <Volume2 aria-hidden />}</button>
          <button type="button" className="genie-btn" data-testid="genie-sound-btn" aria-pressed={prefs.sound} onClick={() => setPrefs((p) => ({ ...p, sound: !p.sound }))} aria-label={prefs.sound ? "Tắt âm thanh nền" : "Bật âm thanh nền (tổng hợp, mặc định tắt)"} title={prefs.sound ? "Tắt âm thanh nền" : "Bật âm thanh nền"}><AudioLines aria-hidden /></button>
          <button type="button" className="genie-btn" aria-pressed={prefs.still} onClick={() => setPrefs((p) => ({ ...p, still: !p.still }))} aria-label={prefs.still ? "Bật hoạt ảnh" : "Tắt hoạt ảnh"}>{prefs.still ? <Play aria-hidden /> : <Pause aria-hidden />}</button>
          <button type="button" className="genie-btn" onClick={() => dispatch({ type: "DISMISS" })} aria-label="Đóng, AI Thần đèn trở về đèn" data-testid="genie-close"><X aria-hidden /></button>
        </div>

        <div className="genie-scene" data-offline={sm.state === "offline"} data-renderer={renderer}>
          {noCanvas ? <div className="genie-zero"><p>Trình duyệt không vẽ được cảnh. Điều ước và hỏi đáp vẫn dùng bình thường.</p></div> : <div ref={camRef} className="gn-camera" data-testid="genie-camera"><canvas ref={glRef} aria-hidden className="genie-gl" data-testid="genie-gl" /><canvas ref={canvasRef} aria-hidden data-testid="genie-canvas" /></div>}
          <Letterbox on={!reduced && (sm.state === "summoning" || sm.state === "returning")} />
          <div className="genie-ritual"><b>{ritual.labelVi}</b>{mood && <span>· {moodLine(mood.hue, mood.state)}</span>}</div>
          {genieAurora && aurora.open && (
            <AuroraCapsule state={sm.state} subtitle={sub?.text ?? null} still={reduced} muted={prefs.muted} panel={panel} knowOn={knowOn} aurora={aurora}
              lastQuestion={lastTurn?.question ?? lastAsk.current} lastAnswer={lastTurn?.answer?.text ?? (lastAsk.current ? sub?.text ?? null : null)}
              onAurora={setAurora} onPanel={(x) => setPanel(panel === x ? home : x)}
              onToggleMuted={() => setPrefs((pr) => ({ ...pr, muted: !pr.muted }))} onToggleStill={() => setPrefs((pr) => ({ ...pr, still: !pr.still }))}
              zaloChat={zaloChat} onZaloChat={zaloEmbedOk ? (on) => setZaloChat(on ? "loading" : "off") : undefined}
              onMic={() => { const mic = stageRef.current?.querySelector<HTMLButtonElement>('[data-testid="genie-mic"]'); if (mic) mic.click(); else inputRef.current?.focus(); }} />
          )}
        </div>

        <div className="genie-sub" aria-live="polite" data-testid="genie-subtitle" hidden={chatV2 && panel === "thread" ? true : undefined}>
          {sub ? <Subtitle text={sub.text} src={sub.src} reduced={reduced} /> : sm.state === "summoning" ? "Đèn đang sáng dần…" : ""}
        </div>

        {panel === "wishes" && trayOn && <WishTray doc={wishes} onOpen={openTicker} onDecision={() => guide("quyet-dinh")} />}
        {panel === "mood" && <MoodPanel mood={mood ?? null} />}
        {panel === "ledger" && <LedgerPanel doc={ledger ?? null} />}
        {knowOn && panel === "knowledge" && <KnowledgeReview />}
        {studyOn && panel === "study" && <StudyPanel />}
        {improveOn && panel === "improve" && <ImprovePanel onTicker={(t) => guide(undefined, t)} />}
        {rulesOn && panel === "rulebook" && <RulebookPanel journalToken={jt ?? undefined} />}
        {inboxOn && panel === "inbox" && <InboxPanel onTicker={(t) => guide(undefined, t)} suggest={brainSuggest} />}
        {chatV2 && panel === "thread" && <ChatThread turns={turns} reduced={reduced} harvest={brainHarvest && currentUser() != null} feedback={brainFeedback && currentUser() != null} rich={brainAssistUi} onOpen={(f) => guide(f.tab, f.ticker)} onPanel={(p) => setPanel(p)}
          extras={{ pins, onPin: (c) => setPins((l) => togglePin(l, c)), followUps: nextQs, onFollowUp: (f) => { setQ(f); setFromVoice(false); inputRef.current?.focus(); } }} />}

        <form className="genie-dock" onSubmit={submit}>
          <input ref={inputRef} value={q} onChange={(e) => { setQ(e.target.value); if (!e.target.value) setFromVoice(false); dispatch({ type: "INPUT" }); if (e.target.value && sm.state === "idle") dispatch({ type: "SET", state: "listening", user: true }); }}
            placeholder="Hỏi AI Thần đèn: thị trường hôm nay? FPT thế nào? điều ước?" aria-label="Câu hỏi cho AI Thần đèn" maxLength={300} data-testid="genie-input" disabled={busy} />
          {voiceOn && <VoiceButton disabled={busy} onStart={() => { try { window.speechSynthesis?.cancel(); } catch { /* bỏ qua */ } ttsRef.current?.stop(); }}
            onDraft={(t, final) => { setQ(t.slice(0, 300)); setFromVoice(true); dispatch({ type: "INPUT" }); if (final) inputRef.current?.focus(); }} />}
          <button type="submit" className="genie-btn" disabled={busy || !q.trim()}>{busy ? "Đang nghĩ…" : "Hỏi"}</button>
        </form>
        {voiceOn && fromVoice && q.trim() && (
          <div className="gn-voice-heard" data-testid="genie-mic-heard" role="status">
            {heardTickers(q).length ? <>Nghe được mã: <b>{heardTickers(q).join(", ")}</b> — kiểm lại, sửa nếu sai, rồi bấm Hỏi.</> : <>Bản nháp từ micro — kiểm lại rồi bấm Hỏi.</>}
          </div>
        )}
        <div className="genie-hints">
          {["Thị trường hôm nay?", "Điều ước hôm nay", "Tiền mặt", "Điều ước thứ tư"].map((h) => (
            <button key={h} type="button" className="genie-btn" onClick={() => void submit(undefined, h)} disabled={busy}>{h}</button>
          ))}
          <EvidenceBadge kind="exploratory" label="THĂM DÒ: điều ước theo quy tắc Elite HL, chưa kiểm định; sổ WISH-r1 đang ghi" testId="genie-evidence" />
        </div>
        {sm.state === "alert" && <div className="genie-disclaimer"><TriangleAlert size={12} aria-hidden /> Cảnh báo</div>}
      </div>
      {genieAurora && zaloChat !== "off" && <ZaloDock onStatus={setZaloChat} />}
      {genieAurora && aurora.tv === "pip" && <AuroraPip channel={aurora.channel} onExpand={() => setAuroraState((a) => ({ ...a, open: true, tv: "theater" }))} onClose={() => setAurora({ tv: "off" })} />}
    </div>
  );
}
