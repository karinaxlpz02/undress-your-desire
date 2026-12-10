import { BrowserWhisper } from "browser-whisper";
import { notes as fallbackNotes } from "./notes.js";

const channelUrl = "https://api.are.na/v3/channels/notes-on-are-na-about-desire/contents";
const modelName = "whisper-tiny";
const modelSize = "about 120 MB";
const ortVersion = "1.22.0";
const vadVersion = "0.0.30";
const homeView = document.querySelector("#home-view");
const homeCollection = document.querySelector("#home-collection");
const homeTitle = document.querySelector(".welcome h1");
const archiveView = document.querySelector("#archive-view");
const aboutView = document.querySelector("#about-view");
const consentView = document.querySelector("#consent-view");
const siteFooter = document.querySelector("#site-footer");
const archive = document.querySelector("#archive");
const pathsField = document.querySelector("#paths-field");
const themeToggle = document.querySelector("#theme-toggle");
const noteDetailDialog = document.querySelector("#note-detail-dialog");
const noteDetailImage = document.querySelector("#note-detail-image");
const noteDetailText = document.querySelector("#note-detail-text");
const noteDetailLocation = document.querySelector("#note-detail-location");
const noteDetailDate = document.querySelector("#note-detail-date");
const noteDetailAudio = document.querySelector("#note-detail-audio");
const globeMode = document.querySelector("#globe-mode");
const gridMode = document.querySelector("#grid-mode");
const pathsMode = document.querySelector("#paths-mode");
const archiveCount = document.querySelector("#archive-count");
const globe = document.querySelector("#globe");
const pathParticleCanvas = document.querySelector("#path-particles");
const pathParticleContext = pathParticleCanvas.getContext("2d");
const shareParticleCanvas = document.querySelector("#share-particles");
const shareParticleContext = shareParticleCanvas.getContext("2d");
const connectionNote = document.querySelector("#connection-note");
const shareDialog = document.querySelector("#share-dialog");
const status = document.querySelector("#record-status");
const transcript = document.querySelector("#transcript");
const shareMessage = document.querySelector("#share-message");
const startButton = document.querySelector("#record-start");
const stopButton = document.querySelector("#record-stop");
const clearButton = document.querySelector("#record-clear");
const copyButton = document.querySelector("#publish");
const locationInput = document.querySelector("#note-location");
const dateInput = document.querySelector("#note-date");
const imageInput = document.querySelector("#note-image");
const imagePreview = document.querySelector("#image-preview");
const imageName = document.querySelector("#image-name");
const removeImageButton = document.querySelector("#remove-image");
let selectedImage = "";
const consentStepLabel = document.querySelector("#consent-step-label");
const consentHeading = document.querySelector("#consent-heading");
const consentCopy = document.querySelector("#consent-copy");
const consentFields = document.querySelector("#consent-fields");
const compensationFields = document.querySelector("#compensation-fields");
const consentName = document.querySelector("#consent-name");
const consentEmail = document.querySelector("#consent-email");
const consentAddress = document.querySelector("#consent-address");
const consentPaymentMethod = document.querySelector("#consent-payment-method");
const consentPaymentUsername = document.querySelector("#consent-payment-username");
const consentPaymentUsernameLabel = document.querySelector("#consent-payment-username-label");
const consentOptions = document.querySelector("#consent-options");
const consentOptionList = document.querySelector("#consent-option-list");
const consentContinue = document.querySelector("#consent-continue");
const consentShare = document.querySelector("#consent-share");
let consentStep = 1;
let consentIdentity = { name: "", email: "", participation: "", royalty: "" };
let archiveItems = [];
let collectionItems = [];
let archiveLoaded = false;
const pathParticleGroups = new Set();
let pixPointerFrame = 0;
let pixAngle = 0;
let pixLastTouchY = null;
let pathParticleFrame = 0;
let pathPixelRatio = 1;
let sharePixelRatio = 1;
let previousPathsScroll = window.scrollY;
const directMode = location.pathname.toLowerCase().endsWith("/cruise.html") ? "grid" : location.pathname.toLowerCase().endsWith("/wander.html") ? "paths" : "";
const requestedMode = new URLSearchParams(location.search).get("mode");
let currentView = location.hash === "#about" ? "about-view" : (directMode || location.hash === "#archive") ? "archive-view" : "home-view";
let whisper = createWhisper();
let micVAD;
let prepared = false;
let listening = false;
let recordingPaused = false;
let resumeWhenEnded = false;
let recordingRequest = 0;
let transcriptRevision = 0;
let processing = false;
let utteranceNumber = 0;
const utteranceQueue = [];
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition;
let liveTranscriptBase = "";
let currentMode = directMode || (["globe", "grid", "paths"].includes(requestedMode) ? requestedMode : "grid");
transcript.value = sessionStorage.getItem("shared-desires-note-draft") || "";
copyButton.disabled = !transcript.value.trim();

function createWhisper() {
  return new BrowserWhisper({ model: modelName, quantization: "hybrid" });
}

function setStatus(message, speaking = false) {
  status.textContent = message;
  status.classList.toggle("is-recording", speaking);
}

function textFor(item) {
  return item.text || item.content?.plain || item.content?.markdown || item.title || "";
}

function imageFor(item) {
  const image = item.image;
  const imageAttachments = [...(Array.isArray(item.attachments) ? item.attachments : []), item.attachment, item.file]
    .filter(attachment => attachment && (/^image\//i.test(attachment.mime_type || attachment.content_type || attachment.type || "") || /\.(avif|gif|jpe?g|png|webp)(?:$|[?#])/i.test(attachment.url || attachment.src || attachment.download_url || "")))
    .flatMap(attachment => [attachment.url, attachment.src, attachment.download_url, attachment.image?.url, attachment.image?.display?.url]);
  const candidates = [item.imageUrl, image?.large?.url, image?.large?.src, image?.medium?.url, image?.medium?.src, image?.small?.url, image?.small?.src, image?.square?.url, image?.square?.src, image?.display?.url, image?.display?.src, image?.original?.url, image?.original?.src, image?.url, image?.src, image, item.src, item.cover_url, item.thumbnail?.url, item.thumbnail, item.preview_image?.url, item.preview_image, item.metadata?.image_url, ...imageAttachments];
  return candidates.find(candidate => typeof candidate === "string" && (/^https:\/\//i.test(candidate) || candidate.startsWith("data:image/"))) || "";
}

function audioFor(item) {
  const audioExtension = /\.(mp3|wav|ogg|m4a|aac|webm)(?:$|[?#])/i;
  const candidates = [item.audioUrl, item.audio, item.audio_file, item.attachment, item.file, ...(Array.isArray(item.attachments) ? item.attachments : [])];
  for (const candidate of candidates) {
    const url = typeof candidate === "string" ? candidate : candidate?.url || candidate?.src || candidate?.download_url;
    if (typeof url !== "string" || !/^https:\/\//i.test(url) && !/^data:audio\//i.test(url)) continue;
    const type = typeof candidate === "object" ? candidate.mime_type || candidate.content_type || candidate.type || "" : "";
    if (candidate === item.audioUrl || candidate === item.audio || /^audio\//i.test(type) || /^audio$/i.test(type) || audioExtension.test(url) || /^data:audio\//i.test(url)) return url;
  }
  return "";
}

function openNoteDetails(item) {
  noteDetailText.textContent = textFor(item).trim();
  noteDetailLocation.textContent = noteLocation(item);
  noteDetailDate.textContent = noteTime(item);
  const imageUrl = imageFor(item);
  noteDetailDialog.classList.toggle("has-image", Boolean(imageUrl));
  noteDetailImage.hidden = !imageUrl;
  if (imageUrl) noteDetailImage.src = imageUrl;
  else noteDetailImage.removeAttribute("src");
  const audioUrl = audioFor(item);
  noteDetailAudio.pause();
  noteDetailAudio.hidden = !audioUrl;
  noteDetailAudio.removeAttribute("src");
  if (audioUrl) {
    noteDetailAudio.src = audioUrl;
    noteDetailAudio.load();
  }
  noteDetailDialog.showModal();
}

function setNightMode(enabled) {
  document.documentElement.classList.toggle("night-mode", enabled);
  document.body.classList.toggle("night-mode", enabled);
  themeToggle.setAttribute("aria-pressed", String(enabled));
  themeToggle.textContent = enabled ? "Day" : "Night";
  document.querySelector('meta[name="theme-color"]').content = enabled ? "#55499E" : "#F6F6F5";
  try {
    localStorage.setItem("undress-your-desire-theme", enabled ? "night" : "day");
  } catch {}
}

function noteLocation(item) {
  const raw = item.location || item.metadata?.location || item.metadata?.place || item.user?.location;
  const city = item.city || item.metadata?.city || raw?.city || item.user?.city;
  const country = item.country || item.metadata?.country || raw?.country || item.user?.country;
  if (typeof city === "string" && city.trim() && typeof country === "string" && country.trim()) return `${city.trim()}, ${country.trim()}`;
  if (typeof raw === "string" && raw.includes(",")) return raw.split(",").map(part => part.trim()).filter(Boolean).slice(0, 2).join(", ");
  const isArenaNote = item.source === "are.na" || typeof item.id === "number";
  return isArenaNote ? "Location not recorded" : "Providence, USA";
}

function noteTime(item) {
  if (typeof item.dateLabel === "string" && item.dateLabel) return item.dateLabel;
  const raw = item.createdAt || item.created_at || item.metadata?.created_at;
  if (!raw) return "Date not recorded";
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return "Date not recorded";
  const day = String(date.getUTCDate()).padStart(2, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const year = String(date.getUTCFullYear()).slice(-2);
  return `${day}.${month}.${year}`;
}

function websiteNotes() {
  try {
    const notes = JSON.parse(localStorage.getItem("shared-desires-website-notes") || "[]");
    return Array.isArray(notes) ? notes.filter(note => (typeof note.text === "string" && note.text.trim()) || imageFor(note)) : [];
  } catch {
    return [];
  }
}

function renderArchive(items) {
  collectionItems = items.filter(item => textFor(item).trim() || imageFor(item));
  const orbitItems = collectionItems.filter(item => imageFor(item));
  archiveItems = collectionItems.filter(item => textFor(item).trim());
  for (let index = archiveItems.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [archiveItems[index], archiveItems[swap]] = [archiveItems[swap], archiveItems[index]];
  }
  homeCollection.replaceChildren(...archiveItems.map(item => {
    const note = document.createElement("span");
    note.textContent = textFor(item).trim();
    return note;
  }));
  archive.replaceChildren();
  pathsField.replaceChildren();
  globe.replaceChildren();
  if (!collectionItems.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "The archive is waiting for its first line.";
    archive.append(empty);
  }
  if (!archiveItems.length) {
    pathsField.textContent = "The archive is waiting for its first line.";
  }
  const pathItems = [...archiveItems];
  for (let index = pathItems.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [pathItems[index], pathItems[swap]] = [pathItems[swap], pathItems[index]];
  }
  const cruiseDuration = Math.max(36, pathItems.length * 1.6);
  const cruiseNotes = [];

  archiveItems.forEach((item, index) => {
    const text = textFor(item).trim();
    const card = document.createElement("article");
    card.className = "desire-card";
    if (text) {
      const content = document.createElement("button");
      content.type = "button";
      content.className = "note-open-trigger";
      content.textContent = text;
      content.setAttribute("aria-label", `Open note: ${text}`);
      content.addEventListener("click", () => openNoteDetails(item));
      card.append(content);
    }
    const cardImage = imageFor(item);
    if (cardImage) {
      const image = document.createElement("img");
      image.className = "desire-image";
      image.src = cardImage;
      image.alt = "Image shared with this desire";
      image.loading = "lazy";
      card.append(image);
    }
    const meta = document.createElement("span");
    meta.className = "card-meta";
    meta.textContent = `${noteLocation(item)} · ${noteTime(item)}`;
    card.append(meta);
    archive.append(card);

    const pathItem = pathItems[index];
    const pathText = textFor(pathItem).trim();
    const pathNote = document.createElement("button");
    pathNote.type = "button";
    pathNote.className = "path-note";
    pathNote.textContent = pathText;
    pathNote.setAttribute("aria-label", `Open note: ${pathText}`);
    pathNote.addEventListener("click", () => openNoteDetails(pathItem));
    pathNote.dataset.pathNote = "true";
    pathNote.style.setProperty("--cruise-duration", `${cruiseDuration}s`);
    pathsField.append(pathNote);
    cruiseNotes.push(pathNote);

  });
  collectionItems.filter(item => !textFor(item).trim() && imageFor(item)).forEach(item => {
    const card = document.createElement("article");
    card.className = "desire-card";
    const image = document.createElement("img");
    image.className = "desire-image";
    image.src = imageFor(item);
    image.alt = "Image shared in the desire collection";
    image.loading = "eager";
    card.append(image);
    const meta = document.createElement("span");
    meta.className = "card-meta";
    meta.textContent = `${noteLocation(item)} · ${noteTime(item)}`;
    card.append(meta);
    archive.append(card);
  });
  if (cruiseNotes.length) {
    const cruiseGap = 20;
    const cruiseHeights = cruiseNotes.map(note => note.offsetHeight);
    const cruiseTravel = cruiseHeights.reduce((total, height) => total + height + cruiseGap, 0);
    let cruiseOffset = 0;
    cruiseNotes.forEach((note, index) => {
      note.style.setProperty("--cruise-top", `${-cruiseTravel / 2}px`);
      note.style.setProperty("--cruise-quarter-top", `${-cruiseTravel / 4}px`);
      note.style.setProperty("--cruise-quarter-bottom", `${cruiseTravel / 4}px`);
      note.style.setProperty("--cruise-bottom", `${cruiseTravel / 2}px`);
      note.style.setProperty("--cruise-delay", `${-(cruiseOffset / cruiseTravel) * cruiseDuration}s`);
      cruiseOffset += cruiseHeights[index] + cruiseGap;
    });
  }
  const pixCount = orbitItems.length;
  pixAngle = 0;
  const ringCount = Math.max(1, Math.round(Math.sqrt(pixCount / 2)));
  const ringWeights = Array.from({ length: ringCount }, (_, ring) => {
    const latitude = 90 - (ring + .5) * 180 / ringCount;
    return Math.cos(latitude * Math.PI / 180);
  });
  const ringWeightTotal = ringWeights.reduce((total, weight) => total + weight, 0) || 1;
  const ringCounts = ringWeights.map(weight => Math.floor(pixCount * weight / ringWeightTotal));
  const unassigned = pixCount - ringCounts.reduce((total, count) => total + count, 0);
  ringWeights.map((weight, ring) => ({ ring, fraction: pixCount * weight / ringWeightTotal - ringCounts[ring] }))
    .sort((a, b) => b.fraction - a.fraction)
    .slice(0, unassigned)
    .forEach(({ ring }) => { ringCounts[ring] += 1; });
  let ring = 0;
  let column = 0;
  const maxTileSize = window.matchMedia("(max-width: 699px)").matches ? 72 : 96;
  const tileSize = pixCount ? Math.max(28, maxTileSize * Math.sqrt(6 / pixCount)) : maxTileSize;
  globe.style.setProperty("--pix-tile-size", `${tileSize}px`);
  orbitItems.forEach((item, index) => {
    const globeImage = document.createElement("span");
    globeImage.className = "globe-note globe-image";
    while (ring < ringCount && column >= ringCounts[ring]) {
      ring += 1;
      column = 0;
    }
    const latitude = 90 - (ring + .5) * 180 / ringCount;
    const longitude = column * 360 / Math.max(1, ringCounts[ring]) + (ring % 2) * 180 / Math.max(1, ringCounts[ring]);
    globeImage.style.setProperty("--pix-latitude", `${latitude}deg`);
    globeImage.style.setProperty("--pix-longitude", `${longitude}deg`);
    globeImage.style.setProperty("--pix-depth", String(.65 + (index % 3) * .15));
    column += 1;
    const image = document.createElement("img");
    image.src = imageFor(item);
    image.alt = "Image shared in the desire collection";
    image.loading = "eager";
    image.decoding = "async";
    globeImage.append(image);
    globe.append(globeImage);
  });
  archiveCount.textContent = collectionItems.length;
  archive.setAttribute("aria-busy", "false");
  updateCollectionScene();
}

async function loadArchive() {
  if (archiveLoaded) return;
  archiveLoaded = true;
  try {
    const items = [];
    let page = 1;
    const visitedPages = new Set();
    while (page && !visitedPages.has(page)) {
      visitedPages.add(page);
      const url = new URL(channelUrl);
      url.searchParams.set("per", "100");
      url.searchParams.set("page", String(page));
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Are.na returned ${response.status}`);
      const result = await response.json();
      for (const block of result.data || []) {
        if (block.type === "Image") {
          const imageUrl = imageFor(block);
          if (imageUrl) items.push({ id: block.id, imageUrl, author: block.user?.name || "notes on desire", user: block.user, createdAt: block.created_at, location: block.location || block.metadata?.location || block.metadata?.place || block.user?.location, city: block.city || block.metadata?.city || block.user?.city, country: block.country || block.metadata?.country || block.user?.country, metadata: block.metadata, source: "are.na" });
          continue;
        }
        if (block.type !== "Text") {
          const imageUrl = imageFor(block);
          if (imageUrl) items.push({ id: block.id, imageUrl, author: block.user?.name || "notes on desire", user: block.user, createdAt: block.created_at, location: block.location || block.metadata?.location || block.metadata?.place || block.user?.location, city: block.city || block.metadata?.city || block.user?.city, country: block.country || block.metadata?.country || block.user?.country, metadata: block.metadata, source: "are.na" });
          continue;
        }
        const text = block.content?.plain || block.content?.markdown || "";
        if (text.trim()) items.push({ id: block.id, text, author: block.user?.name || "notes on desire", user: block.user, createdAt: block.created_at, location: block.location || block.metadata?.location || block.metadata?.place || block.user?.location, city: block.city || block.metadata?.city || block.user?.city, country: block.country || block.metadata?.country || block.user?.country, metadata: block.metadata, imageUrl: imageFor(block), audioUrl: audioFor(block), attachments: block.attachments, attachment: block.attachment, file: block.file, source: "are.na" });
      }
      page = result.meta?.next_page || null;
    }
    renderArchive([...websiteNotes(), ...items]);
    connectionNote.textContent = `Your notes are saved in this browser · live speech recognition in supported browsers · Whisper fallback (${modelName}, ${modelSize}).`;
  } catch {
    const previewNotes = [
      "Chronically online.",
      "I kiss you friendly,",
      "Having a lover is making a quilt out of many small closed-door rituals until the blanket is so big you can sleep under it every night",
      ...fallbackNotes
    ];
    renderArchive([...websiteNotes(), ...previewNotes.map((text, index) => ({ text, author: "notes on desire", id: `local-${index}` }))]);
    connectionNote.textContent = "Showing the saved notes preview and notes saved in this browser.";
  }
}

async function prepareModel() {
  setStatus(`Downloading ${modelName} model (${modelSize})…`);
  startButton.disabled = true;
  try {
    await whisper.downloadModel({
      model: modelName,
      quantization: "hybrid",
      onProgress: event => {
        if (event.stage === "loading") setStatus(`Preparing ${modelName} · ${Math.round(event.progress * 100)}%`);
      }
    });
    prepared = true;
    setStatus("Whisper is ready. Starting your microphone…");
    return true;
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "The Whisper model could not be prepared.");
    startButton.disabled = false;
    return false;
  }
}

async function startRecording() {
  if (!navigator.mediaDevices?.getUserMedia || (!SpeechRecognition && !window.vad?.MicVAD)) {
    setStatus("Microphone transcription is unavailable in this browser.");
    return;
  }
  const request = ++recordingRequest;
  startButton.disabled = true;
  shareMessage.textContent = "";
  recordingPaused = false;
  stopButton.textContent = "pause";
  try {
    if (SpeechRecognition) {
      if (!recognition) {
        const revision = transcriptRevision;
        recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = document.documentElement.lang || "en-US";
        recognition.onresult = event => {
          if (revision !== transcriptRevision) return;
          const finalParts = [];
          const interimParts = [];
          for (let index = 0; index < event.results.length; index += 1) {
            const part = event.results[index][0]?.transcript?.trim();
            if (!part) continue;
            (event.results[index].isFinal ? finalParts : interimParts).push(part);
          }
          const finalText = finalParts.join(" ");
          const interimText = interimParts.join(" ");
          transcript.value = [liveTranscriptBase, finalText, interimText].filter(Boolean).join(" ");
          copyButton.disabled = !transcript.value.trim();
          if (interimText) setStatus("Your words are appearing as you speak.", true);
          else if (finalText) shareMessage.textContent = "Your words are appearing live. You can edit or copy them.";
        };
        recognition.onerror = event => {
          if (event.error !== "aborted" && event.error !== "no-speech") {
            setStatus(`Live transcription error: ${event.error}. Try again or use a supported browser.`);
          }
        };
        recognition.onend = () => {
          if (recordingPaused) {
            const shouldResume = resumeWhenEnded;
            recognition = null;
            resumeWhenEnded = false;
            if (shouldResume) void startRecording();
            return;
          }
          if (!listening) return;
          try {
            recognition.start();
          } catch {
            setStatus("Speak to add words.", true);
          }
        };
      }
      liveTranscriptBase = transcript.value.trim();
      listening = true;
      recognition.start();
      startButton.disabled = true;
      stopButton.disabled = false;
      setStatus("Speak to add words.", true);
      return;
    }
    if (!prepared && !(await prepareModel())) return;
    if (request !== recordingRequest) return;
    if (!micVAD) {
      micVAD = await window.vad.MicVAD.new({
        onSpeechStart: () => setStatus("Speech detected · pause to see your words", true),
        onSpeechEnd: handleSpeechEnd,
        onnxWASMBasePath: `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ortVersion}/dist/`,
        baseAssetPath: `https://cdn.jsdelivr.net/npm/@ricky0123/vad-web@${vadVersion}/dist/`,
        model: "v5",
        positiveSpeechThreshold: .35,
        negativeSpeechThreshold: .2,
        redemptionMs: 300,
        preSpeechPadMs: 160,
        minSpeechMs: 120
      });
    }
    if (request !== recordingRequest) return;
    micVAD.start();
    listening = true;
    startButton.disabled = true;
    stopButton.disabled = false;
    setStatus("Microphone active · pause between phrases to see your words", true);
  } catch (error) {
    listening = false;
    startButton.disabled = false;
    stopButton.disabled = true;
    setStatus(error instanceof Error ? error.message : "Could not start the microphone.");
  }
}

function handleSpeechEnd(audio) {
  utteranceQueue.push({ id: ++utteranceNumber, audio, revision: transcriptRevision });
  if (listening) setStatus("Transcribing your last phrase…", true);
  void processUtterances();
}

async function processUtterances() {
  if (processing) return;
  processing = true;
  try {
    while (utteranceQueue.length) {
      const item = utteranceQueue.shift();
      if (!item) continue;
      const segments = await whisper.transcribePCM(item.audio).collect();
      if (item.revision !== transcriptRevision) continue;
      const text = segments.map(segment => segment.text.trim()).filter(Boolean).join(" ").trim();
      if (text) {
        transcript.value = `${transcript.value.trim()}${transcript.value.trim() ? " " : ""}${text}`;
        copyButton.disabled = false;
        shareMessage.textContent = "Your words are transcribed.";
      }
      setStatus(listening ? "Microphone active · pause between phrases to see your words" : "Recording finished. Your transcript is ready.", listening);
    }
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Could not transcribe that phrase.", listening);
  } finally {
    processing = false;
  }
}

function stopRecording() {
  if (recognition && listening) recognition.stop();
  recognition = null;
  micVAD?.pause();
  listening = false;
  recordingPaused = false;
  resumeWhenEnded = false;
  startButton.disabled = false;
  stopButton.disabled = true;
  stopButton.textContent = "pause";
  setStatus("Recording finished. Your transcript is ready.");
  if (transcript.value.trim()) copyButton.disabled = false;
  void processUtterances();
}

function clearNote() {
  recordingRequest += 1;
  transcriptRevision += 1;
  if (recognition && listening) recognition.stop();
  recognition = null;
  micVAD?.pause();
  listening = false;
  recordingPaused = false;
  resumeWhenEnded = false;
  liveTranscriptBase = "";
  utteranceQueue.length = 0;
  transcript.value = "";
  transcript.classList.remove("is-disintegrating");
  sessionStorage.removeItem("shared-desires-note-draft");
  copyButton.disabled = true;
  startButton.disabled = false;
  stopButton.disabled = true;
  stopButton.textContent = "pause";
  shareMessage.textContent = "";
  setStatus("Your note is clear. Start speaking to begin again.");
}

function toggleRecording() {
  if (listening) {
    recordingPaused = true;
    listening = false;
    if (recognition) recognition.stop();
    micVAD?.pause();
    stopButton.textContent = "continue recording";
    setStatus("Recording paused. Select Continue Recording to resume.");
    return;
  }
  if (!recordingPaused) return;
  if (recognition) {
    resumeWhenEnded = true;
    return;
  }
  void startRecording();
}

async function shareNote() {
  const text = transcript.value.trim();
  if (!text) return;
  const createdAt = new Date();
  const note = { id: `website-${crypto.randomUUID()}`, text, author: "website visitor", createdAt: createdAt.toISOString(), location: locationInput.value.trim() || "Providence, USA", dateLabel: formatNoteDate(createdAt), ...(selectedImage ? { image: selectedImage } : {}) };
  copyButton.disabled = true;
  shareMessage.textContent = "Your note is dissolving into the collection…";
  await disintegrateShareText();
  try {
    const notes = websiteNotes();
    notes.unshift(note);
    localStorage.setItem("shared-desires-website-notes", JSON.stringify(notes));
    renderArchive([...notes, ...collectionItems.filter(item => !String(item.id || "").startsWith("website-"))]);
    shareMessage.textContent = "Your note has been added to this website’s collection.";
    transcript.value = "";
    transcript.classList.remove("is-disintegrating");
    sessionStorage.removeItem("shared-desires-note-draft");
    clearSelectedImage();
  } catch {
    transcript.classList.remove("is-disintegrating");
    shareMessage.textContent = "This browser could not save the note. Check available site storage and try again.";
    copyButton.disabled = false;
  }
}

function formatNoteDate(date) {
  return `${String(date.getDate()).padStart(2, "0")}.${String(date.getMonth() + 1).padStart(2, "0")}.${String(date.getFullYear()).slice(-2)}`;
}

function clearSelectedImage() {
  selectedImage = "";
  imageInput.value = "";
  imagePreview.removeAttribute("src");
  imagePreview.hidden = true;
  imageName.textContent = "No image selected";
  removeImageButton.hidden = true;
}

function compressImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read that image."));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error("That image could not be opened."));
      image.onload = () => {
        const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", .82));
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function setMode(mode) {
  currentMode = mode;
  globeMode.hidden = mode !== "globe";
  gridMode.hidden = mode !== "grid";
  pathsMode.hidden = mode !== "paths";
  document.querySelectorAll(".mode-nav [data-mode]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.mode === mode)));
  window.scrollTo(0, 0);
  updateCollectionScene();
}

function navigateToMode(mode) {
  if (mode === "grid") window.location.href = "cruise.html";
  else if (mode === "paths") window.location.href = "wander.html";
  else window.location.href = "index.html?mode=globe#archive";
}

function showView(viewId, pushHistory = true) {
  currentView = viewId;
  homeView.hidden = viewId !== "home-view";
  archiveView.hidden = viewId !== "archive-view";
  aboutView.hidden = viewId !== "about-view";
  consentView.hidden = viewId !== "consent-view";
  siteFooter.hidden = viewId === "consent-view" || viewId === "share-view";
  if (pushHistory) {
    const route = viewId.replace("-view", "");
    history.pushState({ viewId }, "", `#${route}`);
  }
  window.scrollTo(0, 0);
  updateCollectionScene();
  if (viewId === "archive-view") {
    setMode(currentMode);
    void loadArchive();
  }
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function resizeParticleCanvases() {
  pathPixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
  sharePixelRatio = pathPixelRatio;
  for (const canvas of [pathParticleCanvas, shareParticleCanvas]) {
    canvas.width = Math.round(window.innerWidth * pathPixelRatio);
    canvas.height = Math.round(window.innerHeight * pathPixelRatio);
    canvas.style.width = `${window.innerWidth}px`;
    canvas.style.height = `${window.innerHeight}px`;
  }
}

function makeLetterParticles(letter, startedAt) {
  const bounds = letter.getBoundingClientRect();
  if (!bounds.width || !bounds.height || !letter.textContent.trim()) return null;
  const style = getComputedStyle(letter);
  const mask = document.createElement("canvas");
  mask.width = Math.max(1, Math.ceil(bounds.width + 2));
  mask.height = Math.max(1, Math.ceil(bounds.height + 2));
  const context = mask.getContext("2d", { willReadFrequently: true });
  context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  context.textBaseline = "top";
  context.fillStyle = "#ff2eab";
  context.fillText(letter.textContent, 0, 0);
  const pixels = context.getImageData(0, 0, mask.width, mask.height).data;
  const points = [];
  for (let y = 0; y < mask.height; y += 2) {
    for (let x = 0; x < mask.width; x += 2) {
      if (pixels[(y * mask.width + x) * 4 + 3] > 48) points.push({ x, y });
    }
  }
  if (!points.length) return null;
  const stride = Math.max(1, Math.ceil(points.length / 70));
  const particles = points.filter((_, index) => index % stride === 0).map(point => {
    const angle = Math.atan2(point.y - bounds.height / 2, point.x - bounds.width / 2) + (Math.random() - .5) * .8;
    const speed = 18 + Math.random() * 60;
    return { x: point.x, y: point.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 12, size: .7 + Math.random() * .7 };
  });
  return { letter, particles, startedAt, duration: 2100 };
}

function splitPathNote(note) {
  if (note.dataset.pathSplit) return;
  note.dataset.pathSplit = "true";
  const text = note.textContent;
  const fragment = document.createDocumentFragment();
  for (const character of Array.from(text)) {
    const span = document.createElement("span");
    span.className = character.trim() ? "path-letter" : "path-space";
    span.textContent = character;
    fragment.append(span);
  }
  note.replaceChildren(fragment);
}

function dissolvePathNote(note) {
  if (note.dataset.pathDissolving) return;
  note.dataset.pathDissolving = "true";
  splitPathNote(note);
  note.classList.add("path-note-dissolving");
  const start = performance.now();
  const letters = [...note.querySelectorAll(".path-letter")].sort((left, right) => {
    const a = left.getBoundingClientRect();
    const b = right.getBoundingClientRect();
    return Math.round(a.top / 3) - Math.round(b.top / 3) || a.left - b.left;
  });
  letters.forEach((letter, index) => {
    letter.style.transitionDelay = `${index * 20}ms`;
    const group = makeLetterParticles(letter, start + index * 20);
    if (group) pathParticleGroups.add(group);
    else letter.classList.add("path-letter-gone");
  });
  if (!pathParticleFrame) pathParticleFrame = requestAnimationFrame(paintPathParticles);
}

function paintPathParticles(now) {
  pathParticleContext.setTransform(pathPixelRatio, 0, 0, pathPixelRatio, 0, 0);
  pathParticleContext.clearRect(0, 0, innerWidth, innerHeight);
  for (const group of pathParticleGroups) {
    if (now < group.startedAt) continue;
    const age = now - group.startedAt;
    const progress = Math.min(age / group.duration, 1);
    const bounds = group.letter.getBoundingClientRect();
    const opacity = Math.pow(1 - progress, 1.45);
    pathParticleContext.fillStyle = `rgba(255,46,171,${opacity})`;
    for (const particle of group.particles) {
      const flutter = Math.sin(age * .003 + particle.x) * 3;
      pathParticleContext.fillRect(bounds.left + particle.x + particle.vx * age * .001 + flutter, bounds.top + particle.y + particle.vy * age * .001, particle.size, particle.size);
    }
    if (progress >= 1) {
      group.letter.classList.add("path-letter-gone");
      pathParticleGroups.delete(group);
    }
  }
  if (pathParticleGroups.size) pathParticleFrame = requestAnimationFrame(paintPathParticles);
  else {
    pathParticleFrame = 0;
    pathParticleContext.clearRect(0, 0, innerWidth, innerHeight);
  }
}

function updatePathsOnScroll() {
  const currentScroll = window.scrollY;
  const scrollMovedContentUp = currentScroll > previousPathsScroll;
  previousPathsScroll = currentScroll;
  if (!scrollMovedContentUp || pathsMode.hidden) return;
  pathsField.querySelectorAll(".path-note:not([data-path-dissolving])").forEach(note => {
    const bounds = note.getBoundingClientRect();
    if (bounds.top < innerHeight * .34 && bounds.bottom > 0) dissolvePathNote(note);
  });
}

function particlesForTextArea(text) {
  const bounds = transcript.getBoundingClientRect();
  const style = getComputedStyle(transcript);
  const fontSize = parseFloat(style.fontSize) || 26;
  const lineHeight = parseFloat(style.lineHeight) || fontSize * 1.34;
  const mask = document.createElement("canvas");
  mask.width = Math.max(1, Math.ceil(bounds.width));
  mask.height = Math.max(1, Math.ceil(bounds.height));
  const context = mask.getContext("2d", { willReadFrequently: true });
  context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  context.textBaseline = "top";
  context.fillStyle = "#ff2eab";
  const lines = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (line && context.measureText(next).width > mask.width) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    lines.push(line);
  }
  lines.forEach((line, index) => context.fillText(line, 0, index * lineHeight, mask.width));
  const pixels = context.getImageData(0, 0, mask.width, mask.height).data;
  const points = [];
  for (let y = 0; y < mask.height; y += 3) {
    for (let x = 0; x < mask.width; x += 3) {
      if (pixels[(y * mask.width + x) * 4 + 3] > 48) points.push({ x, y });
    }
  }
  const stride = Math.max(1, Math.ceil(points.length / 2400));
  return points.filter((_, index) => index % stride === 0).map(point => {
    const angle = Math.atan2(point.y - bounds.height / 2, point.x - bounds.width / 2) + (Math.random() - .5) * .9;
    const speed = 24 + Math.random() * 110;
    return { x: bounds.left + point.x, y: bounds.top + point.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 18, size: .7 + Math.random() * 1.1 };
  });
}

function disintegrateShareText() {
  const particles = particlesForTextArea(transcript.value.trim());
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reducedMotion || !particles.length) return Promise.resolve();
  transcript.classList.add("is-disintegrating");
  shareParticleContext.setTransform(sharePixelRatio, 0, 0, sharePixelRatio, 0, 0);
  const started = performance.now();
  const duration = 1700;
  return new Promise(resolve => {
    const frame = now => {
      shareParticleContext.clearRect(0, 0, innerWidth, innerHeight);
      const progress = Math.min((now - started) / duration, 1);
      shareParticleContext.fillStyle = `rgba(255,46,171,${Math.pow(1 - progress, 1.4)})`;
      for (const particle of particles) {
        const age = now - started;
        const flutterX = Math.sin(age * .002 + particle.y) * 4;
        const flutterY = Math.cos(age * .002 + particle.x) * 4;
        shareParticleContext.fillRect(particle.x + particle.vx * age * .001 + flutterX, particle.y + particle.vy * age * .001 + flutterY, particle.size, particle.size);
      }
      if (progress < 1) requestAnimationFrame(frame);
      else {
        shareParticleContext.clearRect(0, 0, innerWidth, innerHeight);
        resolve();
      }
    };
    requestAnimationFrame(frame);
  });
}

function updateCollectionScene() {
  globe.style.setProperty("--pix-scroll-angle", `${pixAngle}deg`);
  document.querySelector("#collection-scene").style.setProperty("--pix-background-angle", `${pixAngle * .01}deg`);
}

const globeSpace = document.querySelector("#globe-space");
function rotatePixWithScroll(distance) {
  if (currentMode !== "globe" || currentView !== "archive-view") return;
  pixAngle += distance * .36;
  updateCollectionScene();
}
globeSpace.addEventListener("wheel", event => {
  if (currentMode !== "globe" || currentView !== "archive-view") return;
  event.preventDefault();
  const pixels = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * 16 : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? event.deltaY * window.innerHeight : event.deltaY;
  rotatePixWithScroll(pixels);
}, { passive: false });
globeSpace.addEventListener("touchstart", event => {
  if (currentMode === "globe" && currentView === "archive-view") pixLastTouchY = event.touches[0]?.clientY ?? null;
}, { passive: true });
globeSpace.addEventListener("touchmove", event => {
  if (currentMode !== "globe" || currentView !== "archive-view" || pixLastTouchY === null) return;
  event.preventDefault();
  const nextY = event.touches[0]?.clientY;
  if (typeof nextY === "number") rotatePixWithScroll(pixLastTouchY - nextY);
  pixLastTouchY = nextY ?? pixLastTouchY;
}, { passive: false });
globeSpace.addEventListener("touchend", () => { pixLastTouchY = null; }, { passive: true });
globeSpace.addEventListener("pointermove", event => {
  if (event.pointerType === "touch" || pixPointerFrame) return;
  pixPointerFrame = requestAnimationFrame(() => {
    pixPointerFrame = 0;
    const bounds = globeSpace.getBoundingClientRect();
    const x = clamp((event.clientX - bounds.left) / Math.max(1, bounds.width) - .5, -.5, .5);
    const y = clamp((event.clientY - bounds.top) / Math.max(1, bounds.height) - .5, -.5, .5);
    globe.querySelectorAll(".globe-image").forEach(image => {
      const depth = Number(image.style.getPropertyValue("--pix-depth")) || .5;
      image.style.setProperty("--pix-x", `${-x * depth * 38}px`);
      image.style.setProperty("--pix-y", `${-y * depth * 28}px`);
    });
  });
});
globeSpace.addEventListener("pointerleave", () => {
  globe.querySelectorAll(".globe-image").forEach(image => {
    image.style.setProperty("--pix-x", "0px");
    image.style.setProperty("--pix-y", "0px");
  });
});
window.addEventListener("scroll", () => {
  if (currentView === "home-view" && window.scrollY > 0) homeView.classList.add("is-entering");
  updateCollectionScene();
  updatePathsOnScroll();
}, { passive: true });
window.addEventListener("wheel", () => homeView.classList.add("is-entering"), { passive: true, once: true });
window.addEventListener("pointerdown", () => homeView.classList.add("is-entering"), { passive: true, once: true });
window.addEventListener("resize", () => {
  resizeParticleCanvases();
  updateCollectionScene();
});
resizeParticleCanvases();

history.replaceState({ viewId: currentView }, "", location.href);
siteFooter.hidden = false;
if (currentView !== "home-view") showView(currentView, false);
if (directMode) document.title = `${directMode === "grid" ? "Cruise" : "Wander"} | Undress Your Desire`;
themeToggle.addEventListener("click", () => setNightMode(!document.body.classList.contains("night-mode")));
try {
  setNightMode(localStorage.getItem("undress-your-desire-theme") === "night");
} catch {
  setNightMode(false);
}
document.querySelector("#note-detail-close").addEventListener("click", () => noteDetailDialog.close());
noteDetailDialog.addEventListener("click", event => {
  if (event.target === noteDetailDialog) noteDetailDialog.close();
});
noteDetailDialog.addEventListener("close", () => {
  noteDetailAudio.pause();
  noteDetailAudio.removeAttribute("src");
});
document.querySelectorAll(".collection-trigger").forEach(button => button.addEventListener("click", () => {
  if (shareDialog.open) shareDialog.close();
  navigateToMode("grid");
}));
document.querySelectorAll(".mode-nav [data-mode]").forEach(button => button.addEventListener("click", () => navigateToMode(button.dataset.mode)));
document.querySelectorAll(".about-trigger").forEach(button => button.addEventListener("click", () => {
  if (shareDialog.open) shareDialog.close();
  showView("about-view");
}));
window.__desiredPathsNavigationReady = true;
window.addEventListener("popstate", event => showView(event.state?.viewId || "home-view", false));
document.querySelectorAll(".home-trigger").forEach(button => button.addEventListener("click", () => openConsent()));
document.querySelectorAll(".share-trigger").forEach(button => button.addEventListener("click", openShareDialog));
function openShareDialog() {
  dateInput.value = formatNoteDate(new Date());
  shareDialog.showModal();
}
function openConsent() {
  consentStep = 1;
  consentIdentity = { name: "", email: "", address: "", paymentMethod: "", paymentUsername: "", participation: "", royalty: "" };
  consentName.value = "";
  consentEmail.value = "";
  consentAddress.value = "";
  consentPaymentMethod.value = "";
  consentPaymentUsername.value = "";
  renderConsentStep();
  showView("consent-view");
}
function renderConsentStep() {
  const compensationRequested = consentIdentity.royalty === "receive";
  const screens = [
    ["The Terms of Our Intimacy", "Your words may become part of an ongoing creative practice exploring desire and intimacy, extending beyond this website into physical and digital creative objects.\n\nYour contributions will not be sold as data, and your identity will not be published.", [["yes", "You have my consent, xoxo <3"], ["no", "Not today, babe..."]]],
    ["Let's share the pleasure", "If your words become part of a creative object that is sold, would you like to receive 5% of its sale price, excluding taxes, shipping, and refunds?", [["receive", "Absolutely <3"], ["waive", "For the love of it — I waive financial compensation"]]],
    ["Between you and me", compensationRequested
      ? "Share your name, email, mailing address, and Venmo or PayPal username so the creator can arrange compensation. These details will remain private."
      : "Share your name and email so the creator can contact you if your words are used in a commercial object. These details will remain private."]
  ];
  consentStepLabel.textContent = `${consentStep} of 3`;
  consentHeading.textContent = screens[consentStep - 1][0];
  consentCopy.textContent = screens[consentStep - 1][1];
  consentOptions.hidden = consentStep > 2;
  consentOptionList.replaceChildren();
  if (consentStep <= 2) {
    const name = consentStep === 1 ? "participation" : "royalty";
    const currentValue = consentIdentity[name];
    for (const [value, labelText] of screens[consentStep - 1][2]) {
      const label = document.createElement("label");
      label.className = "consent-option";
      const input = document.createElement("input");
      input.type = "radio";
      input.name = `consent-${name}`;
      input.value = value;
      input.checked = currentValue === value;
      input.addEventListener("change", () => {
        consentIdentity[name] = value;
        consentContinue.disabled = false;
      });
      const text = document.createElement("span");
      text.textContent = labelText;
      label.append(input, text);
      consentOptionList.append(label);
    }
  }
  consentFields.hidden = consentStep !== 3;
  compensationFields.hidden = consentStep !== 3 || !compensationRequested;
  consentAddress.required = compensationRequested;
  consentPaymentMethod.required = compensationRequested;
  consentPaymentUsername.required = compensationRequested;
  consentName.value = consentIdentity.name;
  consentEmail.value = consentIdentity.email;
  consentAddress.value = consentIdentity.address;
  consentPaymentMethod.value = consentIdentity.paymentMethod;
  consentPaymentUsername.value = consentIdentity.paymentUsername;
  consentPaymentUsernameLabel.textContent = consentIdentity.paymentMethod === "paypal" ? "PayPal email or username" : consentIdentity.paymentMethod === "venmo" ? "Venmo username" : "Venmo or PayPal username";
  consentContinue.hidden = consentStep === 3;
  consentContinue.textContent = "Continue";
  consentContinue.disabled = consentStep <= 2 && !consentIdentity[consentStep === 1 ? "participation" : "royalty"];
  consentShare.hidden = consentStep !== 3;
  document.querySelector("#consent-back").hidden = false;
  document.querySelector("#consent-back").textContent = "Retrace";
  document.querySelector(".consent-actions").classList.toggle("has-back", consentStep > 1);
}
consentContinue.addEventListener("click", () => {
  consentStep = Math.min(3, consentStep + 1);
  renderConsentStep();
});
consentShare.addEventListener("click", () => {
  if (!consentName.reportValidity() || !consentEmail.reportValidity()) return;
  const compensationRequested = consentIdentity.royalty === "receive";
  if (compensationRequested && (!consentAddress.reportValidity() || !consentPaymentMethod.reportValidity() || !consentPaymentUsername.reportValidity())) return;
  consentIdentity = {
    ...consentIdentity,
    name: consentName.value.trim(),
    email: consentEmail.value.trim(),
    address: compensationRequested ? consentAddress.value.trim() : "",
    paymentMethod: compensationRequested ? consentPaymentMethod.value : "",
    paymentUsername: compensationRequested ? consentPaymentUsername.value.trim() : ""
  };
  showView("share-view");
  openShareDialog();
});
for (const [input, key] of [[consentName, "name"], [consentEmail, "email"], [consentAddress, "address"], [consentPaymentMethod, "paymentMethod"], [consentPaymentUsername, "paymentUsername"]]) {
  input.addEventListener("input", () => { consentIdentity[key] = input.value; });
}
consentPaymentMethod.addEventListener("change", () => {
  consentIdentity.paymentMethod = consentPaymentMethod.value;
  consentPaymentUsernameLabel.textContent = consentPaymentMethod.value === "paypal" ? "PayPal email or username" : consentPaymentMethod.value === "venmo" ? "Venmo username" : "Venmo or PayPal username";
});
document.querySelector("#consent-back").addEventListener("click", () => {
  if (consentStep > 1) {
    consentStep -= 1;
    renderConsentStep();
  } else showView("home-view");
});
startButton.addEventListener("click", startRecording);
stopButton.addEventListener("click", toggleRecording);
clearButton.addEventListener("click", clearNote);
copyButton.addEventListener("click", shareNote);
imageInput.addEventListener("change", async () => {
  const file = imageInput.files?.[0];
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    imageName.textContent = "Choose an image file.";
    imageInput.value = "";
    return;
  }
  try {
    selectedImage = await compressImage(file);
    imagePreview.src = selectedImage;
    imagePreview.hidden = false;
    imageName.textContent = file.name;
    removeImageButton.hidden = false;
  } catch {
    imageName.textContent = "Could not load that image. Try another file.";
    imageInput.value = "";
  }
});
removeImageButton.addEventListener("click", clearSelectedImage);
document.querySelector("#detect-location").addEventListener("click", () => {
  if (!navigator.geolocation) {
    shareMessage.textContent = "Location is unavailable in this browser. You can enter it manually.";
    return;
  }
  shareMessage.textContent = "Finding your location…";
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    locationInput.value = `${coords.latitude.toFixed(4)}, ${coords.longitude.toFixed(4)}`;
    shareMessage.textContent = "Location added. You can edit this text before sharing.";
  }, () => {
    shareMessage.textContent = "Could not access your location. You can enter it manually.";
  }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
});
transcript.addEventListener("input", () => {
  copyButton.disabled = !transcript.value.trim();
  if (transcript.value.trim()) sessionStorage.setItem("shared-desires-note-draft", transcript.value.trim());
  else sessionStorage.removeItem("shared-desires-note-draft");
});
shareDialog.addEventListener("close", () => {
  if (listening || recordingPaused) stopRecording();
});
window.addEventListener("beforeunload", () => {
  micVAD?.destroy?.();
  whisper.dispose();
});
void loadArchive();
