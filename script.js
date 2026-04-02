const DB_NAME = "pulseify-local-db";
const DB_VERSION = 1;
const SESSION_KEY = "pulseify-current-user-id";
const THEME_KEY = "carrot-theme";

const THEMES = {
  carrot: {
    label: "Carrot",
    themeColor: "#07110d"
  },
  moss: {
    label: "Moss",
    themeColor: "#08120d"
  },
  midnight: {
    label: "Midnight",
    themeColor: "#09101a"
  }
};

const NAV_ITEMS = [
  {
    id: "home",
    label: "Home",
    title: "Home",
    subtitle: "Recent uploads and quick picks"
  },
  {
    id: "recent",
    label: "Recent",
    title: "Recently Played",
    subtitle: "Your latest listening history"
  },
  {
    id: "all-songs",
    label: "Songs",
    title: "All Songs",
    subtitle: "Everything in your library"
  },
  {
    id: "liked",
    label: "Liked",
    title: "Liked Songs",
    subtitle: "Your saved favorites"
  }
];

const state = {
  authMode: "login",
  currentUser: null,
  currentView: "home",
  currentTrackId: null,
  searchTerm: "",
  sortMode: "recent",
  filterMode: "all",
  tracks: [],
  playlists: [],
  playlistPickerTrackId: null,
  pendingNewPlaylistTrackId: null,
  editingTrackId: null,
  isUploading: false,
  shuffleEnabled: false,
  repeatMode: "off",
  dragTrackId: null,
  editingCoverArtDataUrl: "",
  editingCoverFileName: "",
  editingCoverFile: null,
  editingCoverPreviewUrl: "",
  theme: localStorage.getItem(THEME_KEY) || "carrot",
  installPromptEvent: null
};

let databasePromise = null;
const playbackUrlCache = new Map();
let toastTimer = null;
let dragDepth = 0;

const navMenu = document.querySelector("#navMenu");
const playlistMenu = document.querySelector("#playlistMenu");
const searchInput = document.querySelector("#searchInput");
const uploadButton = document.querySelector("#uploadButton");
const exportButton = document.querySelector("#exportButton");
const importButton = document.querySelector("#importButton");
const createPlaylistButton = document.querySelector("#createPlaylistButton");
const createPlaylistSidebarButton = document.querySelector("#createPlaylistSidebarButton");
const themeSelect = document.querySelector("#themeSelect");
const shortcutsButton = document.querySelector("#shortcutsButton");
const installButton = document.querySelector("#installButton");
const logoutButton = document.querySelector("#logoutButton");
const userChip = document.querySelector("#userChip");
const hero = document.querySelector("#hero");
const statsGrid = document.querySelector("#statsGrid");
const collectionGrid = document.querySelector("#collectionGrid");
const queueMeta = document.querySelector("#queueMeta");
const queueList = document.querySelector("#queueList");
const trackHeading = document.querySelector("#trackHeading");
const trackMeta = document.querySelector("#trackMeta");
const sortSelect = document.querySelector("#sortSelect");
const filterSelect = document.querySelector("#filterSelect");
const trackList = document.querySelector("#trackList");
const playerCurrent = document.querySelector("#playerCurrent");
const playPauseButton = document.querySelector("#playPauseButton");
const prevButton = document.querySelector("#prevButton");
const nextButton = document.querySelector("#nextButton");
const shuffleButton = document.querySelector("#shuffleButton");
const repeatButton = document.querySelector("#repeatButton");
const progressRange = document.querySelector("#progressRange");
const currentTimeLabel = document.querySelector("#currentTimeLabel");
const durationLabel = document.querySelector("#durationLabel");
const volumeRange = document.querySelector("#volumeRange");
const fileInput = document.querySelector("#fileInput");
const importInput = document.querySelector("#importInput");
const statusToast = document.querySelector("#statusToast");
const dropOverlay = document.querySelector("#dropOverlay");
const authOverlay = document.querySelector("#authOverlay");
const authForm = document.querySelector("#authForm");
const authUsername = document.querySelector("#authUsername");
const authPassword = document.querySelector("#authPassword");
const authSubmitButton = document.querySelector("#authSubmitButton");
const authHint = document.querySelector("#authHint");
const authTabButtons = document.querySelectorAll("[data-auth-mode]");
const createPlaylistModal = document.querySelector("#createPlaylistModal");
const createPlaylistForm = document.querySelector("#createPlaylistForm");
const playlistNameInput = document.querySelector("#playlistNameInput");
const playlistPickerModal = document.querySelector("#playlistPickerModal");
const playlistPickerTitle = document.querySelector("#playlistPickerTitle");
const playlistPickerList = document.querySelector("#playlistPickerList");
const editTrackModal = document.querySelector("#editTrackModal");
const shortcutsModal = document.querySelector("#shortcutsModal");
const editTrackForm = document.querySelector("#editTrackForm");
const editTitleInput = document.querySelector("#editTitleInput");
const editArtistInput = document.querySelector("#editArtistInput");
const editAlbumInput = document.querySelector("#editAlbumInput");
const editCoverInput = document.querySelector("#editCoverInput");
const editCoverPreview = document.querySelector("#editCoverPreview");
const editCoverStatus = document.querySelector("#editCoverStatus");
const clearCoverButton = document.querySelector("#clearCoverButton");
const deleteTrackButton = document.querySelector("#deleteTrackButton");
const audio = document.querySelector("#audioElement");
const themeColorMeta = document.querySelector('meta[name="theme-color"]');

audio.volume = Number(volumeRange.value) / 100;

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function hashString(value) {
  let hash = 2166136261;

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }

  return hash >>> 0;
}

function createId(prefix) {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }

  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function normalizeUsername(value) {
  return value.trim().toLowerCase();
}

function buildPasswordHash(password) {
  return String(hashString(`pulseify::${password}`));
}

function formatTime(totalSeconds) {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) {
    return "0:00";
  }

  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.floor(totalSeconds % 60);
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function formatStorage(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return "0 MB";
  }

  const megabytes = bytes / (1024 * 1024);
  return `${megabytes.toFixed(megabytes >= 10 ? 0 : 1)} MB`;
}

function formatDate(timestamp) {
  if (!timestamp) {
    return "Today";
  }

  return new Date(timestamp).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric"
  });
}

function getCoverColor(seed) {
  const hue = hashString(seed) % 360;
  return `hsl(${hue} 68% 66%)`;
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error("Could not read file."));
    reader.readAsDataURL(blob);
  });
}

function dataUrlToBlob(dataUrl) {
  const [meta, base64] = dataUrl.split(",");
  const mimeMatch = meta.match(/data:(.*);base64/);
  const mimeType = mimeMatch ? mimeMatch[1] : "application/octet-stream";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return new Blob([bytes], { type: mimeType });
}

function readNullTerminatedString(bytes, startIndex) {
  let index = startIndex;

  while (index < bytes.length && bytes[index] !== 0) {
    index += 1;
  }

  const value = new TextDecoder("latin1").decode(bytes.slice(startIndex, index));
  return {
    value,
    nextIndex: index + 1
  };
}

function decodeTextFrame(bytes) {
  if (!bytes?.length) {
    return "";
  }

  const encoding = bytes[0];
  let content = bytes.slice(1);

  if (!content.length) {
    return "";
  }

  if (encoding === 0) {
    return new TextDecoder("latin1").decode(content).replace(/\u0000/g, "").trim();
  }

  if (encoding === 3) {
    return new TextDecoder("utf-8").decode(content).replace(/\u0000/g, "").trim();
  }

  if (encoding === 1 || encoding === 2) {
    if (content.length >= 2 && content[0] === 255 && content[1] === 254) {
      return new TextDecoder("utf-16le").decode(content.slice(2)).replace(/\u0000/g, "").trim();
    }

    if (content.length >= 2 && content[0] === 254 && content[1] === 255) {
      const swapped = new Uint8Array(content.length - 2);
      for (let index = 2; index < content.length; index += 2) {
        swapped[index - 2] = content[index + 1] ?? 0;
        swapped[index - 1] = content[index];
      }
      return new TextDecoder("utf-16le").decode(swapped).replace(/\u0000/g, "").trim();
    }

    return new TextDecoder("utf-16le").decode(content).replace(/\u0000/g, "").trim();
  }

  return "";
}

function readId3FrameSize(bytes, offset, version) {
  if (version === 4) {
    return ((bytes[offset] & 0x7f) << 21)
      | ((bytes[offset + 1] & 0x7f) << 14)
      | ((bytes[offset + 2] & 0x7f) << 7)
      | (bytes[offset + 3] & 0x7f);
  }

  return (bytes[offset] << 24)
    | (bytes[offset + 1] << 16)
    | (bytes[offset + 2] << 8)
    | bytes[offset + 3];
}

async function extractEmbeddedMetadata(file) {
  if (!file.type.includes("mpeg") && !file.name.toLowerCase().endsWith(".mp3")) {
    return {};
  }

  try {
    const headerBuffer = await file.slice(0, 10).arrayBuffer();
    const headerBytes = new Uint8Array(headerBuffer);

    if (headerBytes.length < 10 || String.fromCharCode(...headerBytes.slice(0, 3)) !== "ID3") {
      return {};
    }

    const version = headerBytes[3];
    const tagSize = ((headerBytes[6] & 0x7f) << 21)
      | ((headerBytes[7] & 0x7f) << 14)
      | ((headerBytes[8] & 0x7f) << 7)
      | (headerBytes[9] & 0x7f);

    if (!tagSize) {
      return {};
    }

    const fullBuffer = await file.slice(0, 10 + tagSize).arrayBuffer();
    const bytes = new Uint8Array(fullBuffer);
    const metadata = {};
    let offset = 10;

    while (offset + 10 <= bytes.length) {
      const frameId = new TextDecoder("latin1").decode(bytes.slice(offset, offset + 4));
      const frameSize = readId3FrameSize(bytes, offset + 4, version);

      if (!frameId.trim() || frameSize <= 0) {
        break;
      }

      const frameDataStart = offset + 10;
      const frameDataEnd = frameDataStart + frameSize;

      if (frameDataEnd > bytes.length) {
        break;
      }

      const frameData = bytes.slice(frameDataStart, frameDataEnd);

      if (frameId === "TIT2") {
        metadata.title = decodeTextFrame(frameData);
      } else if (frameId === "TPE1") {
        metadata.artist = decodeTextFrame(frameData);
      } else if (frameId === "TALB") {
        metadata.album = decodeTextFrame(frameData);
      } else if (frameId === "APIC") {
        const encoding = frameData[0];
        const mimeInfo = readNullTerminatedString(frameData, 1);
        let cursor = mimeInfo.nextIndex + 1;

        if (encoding === 1 || encoding === 2) {
          while (cursor + 1 < frameData.length) {
            if (frameData[cursor] === 0 && frameData[cursor + 1] === 0) {
              cursor += 2;
              break;
            }
            cursor += 2;
          }
        } else {
          while (cursor < frameData.length && frameData[cursor] !== 0) {
            cursor += 1;
          }
          cursor += 1;
        }

        const imageBytes = frameData.slice(cursor);
        if (imageBytes.length) {
          metadata.coverArtDataUrl = await blobToDataUrl(new Blob([imageBytes], { type: mimeInfo.value || "image/jpeg" }));
        }
      }

      offset = frameDataEnd;
    }

    return metadata;
  } catch (error) {
    console.error(error);
    return {};
  }
}

function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Database request failed."));
  });
}

function transactionToPromise(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error("Transaction failed."));
    transaction.onabort = () => reject(transaction.error || new Error("Transaction aborted."));
  });
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const database = request.result;

      if (!database.objectStoreNames.contains("users")) {
        const usersStore = database.createObjectStore("users", { keyPath: "id" });
        usersStore.createIndex("usernameKey", "usernameKey", { unique: true });
      }

      if (!database.objectStoreNames.contains("tracks")) {
        const tracksStore = database.createObjectStore("tracks", { keyPath: "id" });
        tracksStore.createIndex("userId", "userId", { unique: false });
      }

      if (!database.objectStoreNames.contains("playlists")) {
        const playlistsStore = database.createObjectStore("playlists", { keyPath: "id" });
        playlistsStore.createIndex("userId", "userId", { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Failed to open database."));
  });
}

function getDatabase() {
  if (!databasePromise) {
    databasePromise = openDatabase();
  }

  return databasePromise;
}

async function getUserById(userId) {
  const database = await getDatabase();
  const transaction = database.transaction("users", "readonly");
  const request = transaction.objectStore("users").get(userId);
  const result = await requestToPromise(request);
  await transactionToPromise(transaction);
  return result ?? null;
}

async function getUserByUsername(usernameKey) {
  const database = await getDatabase();
  const transaction = database.transaction("users", "readonly");
  const request = transaction.objectStore("users").index("usernameKey").get(usernameKey);
  const result = await requestToPromise(request);
  await transactionToPromise(transaction);
  return result ?? null;
}

async function saveUser(user) {
  const database = await getDatabase();
  const transaction = database.transaction("users", "readwrite");
  transaction.objectStore("users").put(user);
  await transactionToPromise(transaction);
}

async function updateCurrentUser(patch) {
  if (!state.currentUser) {
    return;
  }

  state.currentUser = {
    ...state.currentUser,
    ...patch
  };

  await saveUser(state.currentUser);
}

async function getTracksByUser(userId) {
  const database = await getDatabase();
  const transaction = database.transaction("tracks", "readonly");
  const request = transaction.objectStore("tracks").index("userId").getAll(userId);
  const result = await requestToPromise(request);
  await transactionToPromise(transaction);
  return result ?? [];
}

async function saveTracks(tracks) {
  const database = await getDatabase();
  const transaction = database.transaction("tracks", "readwrite");
  const store = transaction.objectStore("tracks");

  tracks.forEach((track) => {
    store.put(track);
  });

  await transactionToPromise(transaction);
}

async function saveTrack(track) {
  await saveTracks([track]);
}

async function deleteTrackById(trackId) {
  const database = await getDatabase();
  const transaction = database.transaction("tracks", "readwrite");
  transaction.objectStore("tracks").delete(trackId);
  await transactionToPromise(transaction);
}

async function getPlaylistsByUser(userId) {
  const database = await getDatabase();
  const transaction = database.transaction("playlists", "readonly");
  const request = transaction.objectStore("playlists").index("userId").getAll(userId);
  const result = await requestToPromise(request);
  await transactionToPromise(transaction);
  return result ?? [];
}

async function savePlaylist(playlist) {
  const database = await getDatabase();
  const transaction = database.transaction("playlists", "readwrite");
  transaction.objectStore("playlists").put(playlist);
  await transactionToPromise(transaction);
}

async function savePlaylists(playlists) {
  const database = await getDatabase();
  const transaction = database.transaction("playlists", "readwrite");
  const store = transaction.objectStore("playlists");

  playlists.forEach((playlist) => {
    store.put(playlist);
  });

  await transactionToPromise(transaction);
}

async function deletePlaylistById(playlistId) {
  const database = await getDatabase();
  const transaction = database.transaction("playlists", "readwrite");
  transaction.objectStore("playlists").delete(playlistId);
  await transactionToPromise(transaction);
}

function getTrackMap() {
  return new Map(state.tracks.map((track) => [track.id, track]));
}

function getRecentTrackIds() {
  return Array.isArray(state.currentUser?.recentTrackIds) ? state.currentUser.recentTrackIds : [];
}

function getCurrentTrack() {
  return state.tracks.find((track) => track.id === state.currentTrackId) ?? null;
}

function getCurrentPlaylist() {
  if (!state.currentView.startsWith("playlist:")) {
    return null;
  }

  const playlistId = state.currentView.slice("playlist:".length);
  return state.playlists.find((playlist) => playlist.id === playlistId) ?? null;
}

function setCurrentView(viewId) {
  state.currentView = viewId;

  if (viewId.startsWith("playlist:")) {
    state.sortMode = "playlist";
    return;
  }

  if (state.sortMode === "playlist") {
    state.sortMode = "recent";
  }
}

function getBaseTracksForView() {
  const tracks = [...state.tracks].sort((left, right) => right.createdAt - left.createdAt);

  if (state.currentView === "recent") {
    const trackMap = getTrackMap();
    return getRecentTrackIds()
      .map((trackId) => trackMap.get(trackId))
      .filter(Boolean);
  }

  if (state.currentView === "liked") {
    return tracks.filter((track) => track.liked);
  }

  const currentPlaylist = getCurrentPlaylist();
  if (currentPlaylist) {
    const trackMap = getTrackMap();
    return currentPlaylist.trackIds
      .map((trackId) => trackMap.get(trackId))
      .filter(Boolean);
  }

  return tracks;
}

function getVisibleTracks() {
  const baseTracks = getBaseTracksForView();
  const playlist = getCurrentPlaylist();
  const term = state.searchTerm.trim().toLowerCase();
  let filteredTracks = [...baseTracks];

  if (state.filterMode === "liked") {
    filteredTracks = filteredTracks.filter((track) => track.liked);
  }

  if (state.filterMode === "cover") {
    filteredTracks = filteredTracks.filter((track) => Boolean(track.coverArtDataUrl));
  }

  if (term) {
    filteredTracks = filteredTracks.filter((track) => {
      const searchText = `${track.title} ${track.artist} ${track.album}`.toLowerCase();
      return searchText.includes(term);
    });
  }

  if (playlist && state.sortMode === "playlist") {
    return filteredTracks;
  }

  filteredTracks.sort((left, right) => {
    if (state.sortMode === "title") {
      return left.title.localeCompare(right.title);
    }

    if (state.sortMode === "artist") {
      return left.artist.localeCompare(right.artist) || left.title.localeCompare(right.title);
    }

    if (state.sortMode === "duration") {
      return (left.duration || 0) - (right.duration || 0) || left.title.localeCompare(right.title);
    }

    return right.createdAt - left.createdAt;
  });

  return filteredTracks;
}

function getQueueTracks() {
  const visibleTracks = getVisibleTracks();
  return visibleTracks.length ? visibleTracks : getBaseTracksForView();
}

function getQueuePreviewTracks(limit = 5) {
  const queue = getQueueTracks();

  if (!queue.length) {
    return [];
  }

  if (!state.currentTrackId) {
    return queue.slice(0, limit);
  }

  if (state.shuffleEnabled) {
    return queue
      .filter((track) => track.id !== state.currentTrackId)
      .slice(0, limit);
  }

  const currentIndex = queue.findIndex((track) => track.id === state.currentTrackId);

  if (currentIndex === -1) {
    return queue.slice(0, limit);
  }

  const previewTracks = [];

  for (let step = 1; step < queue.length + 1 && previewTracks.length < limit; step += 1) {
    let nextIndex = currentIndex + step;

    if (nextIndex >= queue.length) {
      if (state.repeatMode !== "all") {
        break;
      }

      nextIndex %= queue.length;
    }

    const candidate = queue[nextIndex];

    if (!candidate || candidate.id === state.currentTrackId || previewTracks.some((track) => track.id === candidate.id)) {
      continue;
    }

    previewTracks.push(candidate);
  }

  return previewTracks;
}

function getLibraryStats() {
  const totalTracks = state.tracks.length;
  const likedTracks = state.tracks.filter((track) => track.liked).length;
  const totalPlaylists = state.playlists.length;
  const totalBytes = state.tracks.reduce((sum, track) => sum + (track.size || 0), 0);

  return {
    totalTracks,
    likedTracks,
    totalPlaylists,
    totalBytes
  };
}

function getViewMeta() {
  const playlist = getCurrentPlaylist();

  if (playlist) {
    return {
      title: playlist.name,
      subtitle: `${playlist.trackIds.length} song${playlist.trackIds.length === 1 ? "" : "s"} in this playlist`,
      description: "A custom playlist built from the songs you uploaded to this browser."
    };
  }

  if (state.currentView === "recent") {
    return {
      title: "Recently Played",
      subtitle: "Jump back into the tracks you played most recently",
      description: "A short listening history that stays with your local account on this browser."
    };
  }

  if (state.currentView === "liked") {
    return {
      title: "Liked Songs",
      subtitle: "All the tracks you marked as favorites",
      description: "Keep your best picks close and jump back in any time."
    };
  }

  if (state.currentView === "all-songs") {
    return {
      title: "All Songs",
      subtitle: "Everything you uploaded from your device",
      description: "Your full local library, saved permanently in this browser for your account."
    };
  }

  return {
    title: "Your Local Library",
    subtitle: "Upload songs, build playlists, and keep every account separate",
    description: "This app works like a Spotify-style personal locker for audio files stored directly from your device."
  };
}

function setRangeProgress(range, value) {
  range.style.setProperty("--range-progress", `${value}%`);
}

function openModal(modal) {
  modal.classList.remove("hidden");
}

function closeModal(modal) {
  modal.classList.add("hidden");
}

function revokeEditCoverPreviewUrl() {
  if (state.editingCoverPreviewUrl) {
    URL.revokeObjectURL(state.editingCoverPreviewUrl);
    state.editingCoverPreviewUrl = "";
  }
}

function renderEditCoverPreview() {
  if (!editCoverPreview) {
    return;
  }

  if (state.editingCoverPreviewUrl) {
    editCoverPreview.innerHTML = `<img src="${state.editingCoverPreviewUrl}" alt="Song cover preview">`;
    return;
  }

  if (state.editingCoverArtDataUrl) {
    editCoverPreview.innerHTML = `<img src="${state.editingCoverArtDataUrl}" alt="Song cover preview">`;
    return;
  }

  const track = state.tracks.find((item) => item.id === state.editingTrackId);
  const fallbackLabel = (track?.title || "C").charAt(0).toUpperCase();
  editCoverPreview.textContent = fallbackLabel;
}

function renderEditCoverStatus() {
  if (!editCoverStatus) {
    return;
  }

  const selectedFile = editCoverInput?.files?.[0] ?? null;

  if (selectedFile) {
    editCoverStatus.textContent = `Selected: ${selectedFile.name}`;
    return;
  }

  if (state.editingCoverFileName) {
    editCoverStatus.textContent = `Selected: ${state.editingCoverFileName}`;
    return;
  }

  if (state.editingCoverArtDataUrl) {
    editCoverStatus.textContent = "Current cover will be used.";
    return;
  }

  editCoverStatus.textContent = "No cover selected.";
}

function resetEditTrackState() {
  state.editingTrackId = null;
  state.editingCoverArtDataUrl = "";
  state.editingCoverFileName = "";
  state.editingCoverFile = null;
  revokeEditCoverPreviewUrl();

  if (editCoverInput) {
    editCoverInput.value = "";
  }

  if (editCoverPreview) {
    editCoverPreview.innerHTML = "";
  }

  renderEditCoverStatus();
}

function closeAllModals() {
  closeModal(createPlaylistModal);
  closeModal(playlistPickerModal);
  closeModal(editTrackModal);
  closeModal(shortcutsModal);
  state.playlistPickerTrackId = null;
  state.pendingNewPlaylistTrackId = null;
  resetEditTrackState();
}

function showToast(message) {
  statusToast.textContent = message;
  statusToast.classList.add("visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    statusToast.classList.remove("visible");
  }, 2600);
}

function updateInstallButton() {
  if (!installButton) {
    return;
  }

  const isStandalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;

  installButton.classList.remove("hidden");
  installButton.disabled = isStandalone;
  installButton.textContent = isStandalone ? "Installed" : "Install App";
}

function applyTheme(themeName, options = {}) {
  const { persist = true, silent = false } = options;
  const nextTheme = THEMES[themeName] ? themeName : "carrot";

  state.theme = nextTheme;

  if (nextTheme === "carrot") {
    delete document.body.dataset.theme;
  } else {
    document.body.dataset.theme = nextTheme;
  }

  if (themeSelect) {
    themeSelect.value = nextTheme;
  }

  if (themeColorMeta) {
    themeColorMeta.setAttribute("content", THEMES[nextTheme].themeColor);
  }

  if (persist) {
    localStorage.setItem(THEME_KEY, nextTheme);
  }

  if (!silent) {
    showToast(`Theme switched to ${THEMES[nextTheme].label}.`);
  }
}

function cycleTheme() {
  const themeNames = Object.keys(THEMES);
  const currentIndex = themeNames.indexOf(state.theme);
  const nextIndex = currentIndex === -1 ? 0 : (currentIndex + 1) % themeNames.length;
  applyTheme(themeNames[nextIndex]);
}

function openShortcutsModal() {
  openModal(shortcutsModal);
}

async function installApp() {
  if (!state.installPromptEvent) {
    showToast("Install is available from the browser menu on this device.");
    return;
  }

  const installPromptEvent = state.installPromptEvent;

  try {
    await installPromptEvent.prompt();
    await installPromptEvent.userChoice;
  } catch (error) {
    console.error(error);
  } finally {
    state.installPromptEvent = null;
    updateInstallButton();
  }
}

async function registerServiceWorker() {
  if (!("serviceWorker" in navigator) || location.protocol === "file:") {
    return;
  }

  try {
    let hasReloadedForNewWorker = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (hasReloadedForNewWorker) {
        return;
      }

      hasReloadedForNewWorker = true;
      window.location.reload();
    });

    const registration = await navigator.serviceWorker.register("./service-worker.js");
    await registration.update();
  } catch (error) {
    console.error(error);
  }
}

function updateAuthCopy() {
  authTabButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.authMode === state.authMode);
  });

  const isLogin = state.authMode === "login";
  authSubmitButton.textContent = isLogin ? "Log In" : "Create Account";
  authHint.textContent = isLogin
    ? "Use your existing local account to continue."
    : "Create a new browser-only account for your music library.";
  authPassword.autocomplete = isLogin ? "current-password" : "new-password";
}

function renderNavMenu() {
  const stats = getLibraryStats();
  const countMap = {
    home: stats.totalTracks,
    recent: getRecentTrackIds().length,
    "all-songs": stats.totalTracks,
    liked: stats.likedTracks
  };

  navMenu.innerHTML = NAV_ITEMS.map((item) => `
    <button class="nav-button ${state.currentView === item.id ? "active" : ""}" data-view="${item.id}" type="button">
      <span>${escapeHtml(item.label)}</span>
      <strong>${escapeHtml(item.title)}</strong>
      <small>${countMap[item.id]} items / ${escapeHtml(item.subtitle)}</small>
    </button>
  `).join("");
}

function renderPlaylistMenu() {
  if (!state.playlists.length) {
    playlistMenu.innerHTML = `
      <div class="track-empty">
        No playlists yet. Create one to organize the songs you upload.
      </div>
    `;
    return;
  }

  playlistMenu.innerHTML = state.playlists.map((playlist) => `
    <button class="playlist-button ${state.currentView === `playlist:${playlist.id}` ? "active" : ""}" data-playlist-view="${playlist.id}" type="button">
      <span>Playlist</span>
      <strong>${escapeHtml(playlist.name)}</strong>
      <small>${playlist.trackIds.length} song${playlist.trackIds.length === 1 ? "" : "s"}</small>
    </button>
  `).join("");
}

function renderUserChip() {
  if (!state.currentUser) {
    userChip.textContent = "Signed out";
    return;
  }

  userChip.textContent = `@${state.currentUser.username} / ${state.tracks.length} songs`;
}

function renderHero() {
  const stats = getLibraryStats();
  const viewMeta = getViewMeta();
  const currentTrack = getCurrentTrack();
  const currentPlaylist = getCurrentPlaylist();
  const visibleTracks = getVisibleTracks();
  const featuredTrack = currentTrack ?? visibleTracks[0] ?? state.tracks[0] ?? null;
  const heroNowClass = featuredTrack?.coverArtDataUrl ? "hero-now has-cover" : "hero-now";
  const heroCoverMarkup = featuredTrack?.coverArtDataUrl
    ? `<img class="hero-now-cover" src="${featuredTrack.coverArtDataUrl}" alt="">`
    : "";
  const primaryLabel = featuredTrack
    ? currentTrack && !audio.paused
      ? "Pause"
      : "Play"
    : "Add Songs";
  const secondaryLabel = state.playlists.length ? "New Playlist" : "Create Playlist";

  hero.innerHTML = `
    <div class="hero-layout">
      <div class="hero-copy">
        <p class="section-tag">${state.currentUser ? `Logged in as ${escapeHtml(state.currentUser.username)}` : "Local mode"}</p>
        <h2>${escapeHtml(viewMeta.title)}</h2>
        <p class="hero-subcopy">${escapeHtml(viewMeta.subtitle)}</p>

        <div class="hero-meta">
          <span>${stats.totalTracks} songs</span>
          <span>${stats.likedTracks} liked</span>
          <span>${stats.totalPlaylists} playlists</span>
          <span>${formatStorage(stats.totalBytes)} stored</span>
        </div>

        <div class="hero-actions">
          <button id="heroPrimaryButton" class="pill-button accent-button" type="button">${primaryLabel}</button>
          <button id="heroSecondaryButton" class="pill-button" type="button">${secondaryLabel}</button>
          ${currentPlaylist ? '<button id="heroRenamePlaylistButton" class="pill-button" type="button">Rename Playlist</button>' : ""}
          ${currentPlaylist ? '<button id="heroDeletePlaylistButton" class="pill-button danger-button" type="button">Delete Playlist</button>' : ""}
        </div>
      </div>

      <div class="${heroNowClass}">
        ${heroCoverMarkup}
        <div class="hero-now-copy">
          <p class="section-tag">Now Playing</p>
          <strong>${escapeHtml(featuredTrack ? featuredTrack.title : "No song selected")}</strong>
          <p>${escapeHtml(featuredTrack ? `${featuredTrack.artist} / ${formatTime(featuredTrack.duration)}` : "Upload audio files from your device to begin.")}</p>
        </div>
      </div>
    </div>
  `;

  document.querySelector("#heroPrimaryButton")?.addEventListener("click", () => {
    if (featuredTrack) {
      playTrack(featuredTrack.id);
      return;
    }

    triggerUpload();
  });

  document.querySelector("#heroSecondaryButton")?.addEventListener("click", () => {
    openCreatePlaylistModal();
  });

  document.querySelector("#heroRenamePlaylistButton")?.addEventListener("click", async () => {
    await renameCurrentPlaylist();
  });

  document.querySelector("#heroDeletePlaylistButton")?.addEventListener("click", async () => {
    await deleteCurrentPlaylist();
  });
}

function renderStatsGrid() {
  if (!statsGrid) {
    return;
  }

  const stats = getLibraryStats();
  const cards = [
    {
      label: "Songs",
      value: stats.totalTracks
    },
    {
      label: "Liked Songs",
      value: stats.likedTracks
    },
    {
      label: "Playlists",
      value: stats.totalPlaylists
    },
    {
      label: "Storage",
      value: formatStorage(stats.totalBytes)
    }
  ];

  statsGrid.innerHTML = cards.map((card) => `
    <article class="stat-chip">
      <span>${escapeHtml(card.label)}</span>
      <strong>${escapeHtml(card.value)}</strong>
    </article>
  `).join("");
}

function renderCollectionGrid() {
  if (!collectionGrid) {
    return;
  }

  const likedCount = state.tracks.filter((track) => track.liked).length;
  const recentCount = getRecentTrackIds().length;
  const libraryCards = [
    {
      id: "recent",
      kind: "view",
      title: `Recently Played (${recentCount})`
    },
    {
      id: "all-songs",
      kind: "view",
      title: `All Songs (${state.tracks.length})`
    },
    {
      id: "liked",
      kind: "view",
      title: `Liked Songs (${likedCount})`
    },
    ...state.playlists.map((playlist) => ({
      id: playlist.id,
      kind: "playlist",
      title: `${playlist.name} (${playlist.trackIds.length})`
    }))
  ];

  if (!libraryCards.length) {
    collectionGrid.innerHTML = "";
    return;
  }

  collectionGrid.innerHTML = libraryCards.map((card) => {
    const isActive = card.kind === "playlist"
      ? state.currentView === `playlist:${card.id}`
      : state.currentView === card.id;

    return `
      <button
        class="collection-pill ${isActive ? "active" : ""}"
        data-collection-kind="${card.kind}"
        data-collection-id="${card.id}"
        type="button"
      >
        ${escapeHtml(card.title)}
      </button>
    `;
  }).join("");
}

function renderQueue() {
  if (!queueList || !queueMeta) {
    return;
  }

  if (!state.currentUser) {
    queueMeta.textContent = "";
    queueList.innerHTML = "";
    return;
  }

  if (!state.tracks.length) {
    queueMeta.textContent = "";
    queueList.innerHTML = `
      <div class="queue-empty">
        Add songs from your device to build a queue.
      </div>
    `;
    return;
  }

  const previewTracks = getQueuePreviewTracks();
  const currentTrack = getCurrentTrack();

  if (state.shuffleEnabled) {
    queueMeta.textContent = `${previewTracks.length} candidate${previewTracks.length === 1 ? "" : "s"} from this view`;
  } else if (!currentTrack) {
    queueMeta.textContent = `${previewTracks.length} track${previewTracks.length === 1 ? "" : "s"} ready`;
  } else if (previewTracks.length) {
    queueMeta.textContent = `${previewTracks.length} song${previewTracks.length === 1 ? "" : "s"} coming up`;
  } else {
    queueMeta.textContent = "End of queue";
  }

  if (!previewTracks.length) {
    queueList.innerHTML = `
      <div class="queue-empty">
        ${escapeHtml(currentTrack
          ? state.shuffleEnabled
            ? "Shuffle is on. The next song comes from the active view."
            : "You reached the end of this queue. Turn on Repeat All or switch views."
          : "Press play to start listening from this view.")}
      </div>
    `;
    return;
  }

  queueList.innerHTML = previewTracks.map((track, index) => {
    const coverColor = getCoverColor(track.id);
    const itemLabel = String(index + 1);

    return `
      <button class="queue-item" data-queue-play="${track.id}" type="button">
        <span class="queue-item-number">${itemLabel}</span>
        <div class="track-cover" style="--cover-color: ${coverColor};">
          ${track.coverArtDataUrl
            ? `<img class="track-cover-image" src="${track.coverArtDataUrl}" alt="${escapeHtml(track.title)} cover art">`
            : escapeHtml(track.title.charAt(0).toUpperCase())}
        </div>
        <div class="queue-copy">
          <strong>${escapeHtml(track.title)}</strong>
          <span>${escapeHtml(`${track.artist} / ${formatTime(track.duration)}`)}</span>
        </div>
        <span class="queue-item-action">Play</span>
      </button>
    `;
  }).join("");
}

function isPlaylistReorderEnabled() {
  return Boolean(getCurrentPlaylist()) && state.sortMode === "playlist";
}

function clearTrackDragState() {
  state.dragTrackId = null;

  if (!trackList) {
    return;
  }

  trackList.querySelectorAll(".track-row.dragging, .track-row.drag-target").forEach((row) => {
    row.classList.remove("dragging", "drag-target");
  });
}

function renderTrackList() {
  const tracks = getVisibleTracks();
  const playlist = getCurrentPlaylist();
  const reorderEnabled = Boolean(playlist) && state.sortMode === "playlist";
  const title = playlist
    ? playlist.name
    : state.currentView === "recent"
      ? "Recently Played"
    : state.currentView === "liked"
      ? "Liked Songs"
      : state.currentView === "all-songs"
        ? "All Songs"
        : "Recently Added";

  trackHeading.textContent = title;
  trackMeta.textContent = `${tracks.length} song${tracks.length === 1 ? "" : "s"}${state.searchTerm.trim() ? " matching search" : ""}${playlist ? reorderEnabled ? " / Drag tracks to reorder" : " / Switch to Playlist order to reorder" : ""}`;

  if (!tracks.length) {
    const emptyMessage = state.searchTerm.trim()
      ? `Nothing matched "${state.searchTerm}".`
      : playlist
        ? "This playlist is empty. Save songs into it from any track."
        : state.currentView === "recent"
          ? "You have not played any songs yet."
        : state.currentView === "liked"
          ? "You have not liked any songs yet."
          : "Your library is empty. Add songs from your device to begin.";

    const buttonLabel = state.currentView === "liked" ? "Open All Songs" : "Add Songs";
    const buttonAction = state.currentView === "liked" ? "all-songs" : "upload";

    trackList.innerHTML = `
      <div class="track-empty">
        <p>${escapeHtml(emptyMessage)}</p>
        <button class="track-action-button primary" data-empty-action="${buttonAction}" type="button">${buttonLabel}</button>
      </div>
    `;
    return;
  }

  trackList.innerHTML = tracks.map((track) => {
    const active = state.currentTrackId === track.id;
    const coverColor = getCoverColor(track.id);
    const playLabel = active && !audio.paused ? "Pause" : "Play";

    return `
      <article class="track-row ${active ? "active" : ""} ${reorderEnabled ? "reorderable" : ""}" data-track-id="${track.id}" tabindex="0" role="button" ${reorderEnabled ? 'draggable="true"' : ""}>
        <div class="track-left">
          <div class="track-cover" style="--cover-color: ${coverColor};">
            ${track.coverArtDataUrl
              ? `<img class="track-cover-image" src="${track.coverArtDataUrl}" alt="${escapeHtml(track.title)} cover art">`
              : escapeHtml(track.title.charAt(0).toUpperCase())}
          </div>
          <div class="track-copy">
            <h3 class="track-title">${escapeHtml(track.title)}</h3>
            <p class="track-subtitle">${escapeHtml(track.artist)}</p>
          </div>
        </div>

        <div class="track-right">
          ${reorderEnabled ? '<span class="track-order-hint">Drag</span>' : ""}
          <span class="track-duration">${escapeHtml(formatTime(track.duration))}</span>
          <button class="track-action-button ${track.liked ? "liked" : ""}" data-action="like" data-track-id="${track.id}" type="button">${track.liked ? "Liked" : "Like"}</button>
          <button class="track-action-button" data-action="playlist" data-track-id="${track.id}" type="button">Save</button>
          <button class="track-action-button" data-action="edit" data-track-id="${track.id}" type="button">Edit</button>
          ${playlist ? `<button class="track-action-button" data-action="remove-from-playlist" data-track-id="${track.id}" type="button">Remove</button>` : ""}
          <button class="track-action-button primary" data-action="play" data-track-id="${track.id}" type="button">${playLabel}</button>
        </div>
      </article>
    `;
  }).join("");
}

function renderPlayer() {
  const currentTrack = getCurrentTrack();
  const repeatLabelMap = {
    off: "Repeat Off",
    all: "Repeat All",
    one: "Repeat One"
  };

  if (!currentTrack) {
    playerCurrent.innerHTML = `
      <p>Nothing playing</p>
      <h3>Carrot is ready</h3>
      <p>Add a local audio file to start listening.</p>
    `;
    playPauseButton.textContent = "Play";
    playPauseButton.disabled = !state.tracks.length;
    prevButton.disabled = !state.tracks.length;
    nextButton.disabled = !state.tracks.length;
    progressRange.value = "0";
    currentTimeLabel.textContent = "0:00";
    durationLabel.textContent = "0:00";
    setRangeProgress(progressRange, 0);
    setRangeProgress(volumeRange, Number(volumeRange.value));
    shuffleButton.textContent = "Shuffle Off";
    shuffleButton.classList.remove("toggled");
    repeatButton.textContent = repeatLabelMap[state.repeatMode];
    repeatButton.classList.toggle("toggled", state.repeatMode !== "off");
    return;
  }

  const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : currentTrack.duration;
  const currentTime = audio.currentTime || 0;
  const progressValue = duration > 0 ? Math.round((currentTime / duration) * 100) : 0;
  const coverColor = getCoverColor(currentTrack.id);

  playerCurrent.innerHTML = `
    <div class="player-media">
      <div class="player-thumb" style="--cover-color: ${coverColor};">
        ${currentTrack.coverArtDataUrl
          ? `<img class="track-cover-image" src="${currentTrack.coverArtDataUrl}" alt="${escapeHtml(currentTrack.title)} cover art">`
          : escapeHtml(currentTrack.title.charAt(0).toUpperCase())}
      </div>
      <div>
        <p>${escapeHtml(currentTrack.artist)}</p>
        <h3>${escapeHtml(currentTrack.title)}</h3>
        <p>${escapeHtml(currentTrack.album)}</p>
      </div>
    </div>
  `;

  playPauseButton.textContent = !audio.paused ? "Pause" : "Play";
  playPauseButton.disabled = false;
  prevButton.disabled = false;
  nextButton.disabled = false;
  shuffleButton.textContent = state.shuffleEnabled ? "Shuffle On" : "Shuffle Off";
  shuffleButton.classList.toggle("toggled", state.shuffleEnabled);
  repeatButton.textContent = repeatLabelMap[state.repeatMode];
  repeatButton.classList.toggle("toggled", state.repeatMode !== "off");
  progressRange.value = String(progressValue * 10);
  currentTimeLabel.textContent = formatTime(currentTime);
  durationLabel.textContent = formatTime(duration);
  setRangeProgress(progressRange, progressValue);
  setRangeProgress(volumeRange, Number(volumeRange.value));
}

function renderPlaylistPicker() {
  const track = state.tracks.find((item) => item.id === state.playlistPickerTrackId);

  if (!track) {
    playlistPickerTitle.textContent = "Choose a playlist";
    playlistPickerList.innerHTML = `
      <div class="track-empty">
        Select a song first.
      </div>
    `;
    return;
  }

  playlistPickerTitle.textContent = track.title;

  if (!state.playlists.length) {
    playlistPickerList.innerHTML = `
      <div class="track-empty">
        <p>You do not have any playlists yet.</p>
        <button class="track-action-button primary" data-picker-action="create" type="button">Create Playlist</button>
      </div>
    `;
    return;
  }

  playlistPickerList.innerHTML = `
    ${state.playlists.map((playlist) => {
      const containsTrack = playlist.trackIds.includes(track.id);
      return `
        <article class="playlist-picker-item">
          <div>
            <strong>${escapeHtml(playlist.name)}</strong>
            <p class="track-meta">${playlist.trackIds.length} song${playlist.trackIds.length === 1 ? "" : "s"}</p>
          </div>
          <button class="track-action-button ${containsTrack ? "primary" : ""}" data-playlist-toggle="${playlist.id}" type="button">${containsTrack ? "Remove" : "Add"}</button>
        </article>
      `;
    }).join("")}
    <button class="track-action-button" data-picker-action="create" type="button">Create Another Playlist</button>
  `;
}

function updateControlsAvailability() {
  const hasUser = Boolean(state.currentUser);
  const isAuthVisible = !authOverlay.classList.contains("hidden");
  const hasTracks = state.tracks.length > 0;

  searchInput.disabled = !hasUser;
  sortSelect.disabled = !hasUser;
  filterSelect.disabled = !hasUser;
  uploadButton.disabled = !hasUser || state.isUploading;
  exportButton.disabled = !hasUser || !hasTracks;
  importButton.disabled = !hasUser;
  createPlaylistButton.disabled = !hasUser;
  createPlaylistSidebarButton.disabled = !hasUser;
  logoutButton.disabled = !hasUser || isAuthVisible;
  shuffleButton.disabled = !hasTracks;
  repeatButton.disabled = !hasTracks;
}

function render() {
  renderNavMenu();
  renderPlaylistMenu();
  renderUserChip();
  renderHero();
  renderStatsGrid();
  renderCollectionGrid();
  renderQueue();
  renderTrackList();
  renderPlayer();
  renderPlaylistPicker();
  sortSelect.value = state.sortMode;
  filterSelect.value = state.filterMode;
  updateControlsAvailability();
}

async function loadUserLibrary() {
  if (!state.currentUser) {
    state.tracks = [];
    state.playlists = [];
    return;
  }

  const [tracks, playlists] = await Promise.all([
    getTracksByUser(state.currentUser.id),
    getPlaylistsByUser(state.currentUser.id)
  ]);

  state.tracks = tracks.sort((left, right) => right.createdAt - left.createdAt);
  state.playlists = playlists.sort((left, right) => right.createdAt - left.createdAt);

  const trackIdSet = new Set(state.tracks.map((track) => track.id));
  const existingRecentTrackIds = getRecentTrackIds();
  const seenRecentTrackIds = new Set();
  const recentTrackIds = existingRecentTrackIds.filter((trackId) => {
    if (!trackIdSet.has(trackId) || seenRecentTrackIds.has(trackId)) {
      return false;
    }

    seenRecentTrackIds.add(trackId);
    return true;
  }).slice(0, 20);

  if (
    recentTrackIds.length !== existingRecentTrackIds.length ||
    recentTrackIds.some((trackId, index) => trackId !== existingRecentTrackIds[index])
  ) {
    await updateCurrentUser({ recentTrackIds });
  }

  if (state.currentTrackId && !state.tracks.some((track) => track.id === state.currentTrackId)) {
    state.currentTrackId = null;
  }

  if (getCurrentPlaylist() === null && state.currentView.startsWith("playlist:")) {
    setCurrentView("home");
  }
}

async function activateUser(user) {
  state.currentUser = user;
  state.currentView = "home";
  state.currentTrackId = null;
  state.searchTerm = "";
  state.sortMode = "recent";
  state.filterMode = "all";
  state.shuffleEnabled = false;
  state.repeatMode = "off";
  searchInput.value = "";
  localStorage.setItem(SESSION_KEY, user.id);
  authOverlay.classList.add("hidden");
  authUsername.value = "";
  authPassword.value = "";
  updateAuthCopy();

  clearPlaybackCache();
  audio.pause();
  audio.removeAttribute("src");
  audio.load();

  await loadUserLibrary();

  render();
  showToast(`Welcome, ${user.username}.`);
}

function clearPlaybackCache() {
  playbackUrlCache.forEach((url) => {
    URL.revokeObjectURL(url);
  });

  playbackUrlCache.clear();
}

function resetToSignedOutState() {
  localStorage.removeItem(SESSION_KEY);
  closeAllModals();
  state.currentUser = null;
  state.currentView = "home";
  state.currentTrackId = null;
  state.searchTerm = "";
  state.sortMode = "recent";
  state.filterMode = "all";
  state.shuffleEnabled = false;
  state.repeatMode = "off";
  state.tracks = [];
  state.playlists = [];
  searchInput.value = "";

  clearPlaybackCache();
  audio.pause();
  audio.removeAttribute("src");
  audio.load();
  hideDropOverlay();
  dragDepth = 0;

  authOverlay.classList.remove("hidden");
  updateAuthCopy();
  render();
}

function triggerUpload() {
  if (!state.currentUser || state.isUploading) {
    return;
  }

  fileInput.click();
}

function isAudioFile(file) {
  return file.type.startsWith("audio/") || /\.(mp3|wav|ogg|m4a|aac|flac)$/i.test(file.name);
}

function showDropOverlay() {
  dropOverlay.classList.remove("hidden");
}

function hideDropOverlay() {
  dropOverlay.classList.add("hidden");
}

function dragHasFiles(dataTransfer) {
  return Array.from(dataTransfer?.types || []).includes("Files");
}

function parseFileName(fileName) {
  const baseName = fileName.replace(/\.[^/.]+$/, "").trim();

  if (baseName.includes(" - ")) {
    const [artist, ...titleParts] = baseName.split(" - ");
    const title = titleParts.join(" - ").trim();

    if (artist.trim() && title) {
      return {
        artist: artist.trim(),
        title
      };
    }
  }

  return {
    artist: "Local Upload",
    title: baseName || "Untitled Track"
  };
}

function getDuplicateKeyFromFile(file) {
  return `${file.name.toLowerCase()}::${file.size}`;
}

function getDuplicateKeyFromTrack(track) {
  const name = track.originalFileName || `${track.title}-${track.artist}`;
  return `${String(name).toLowerCase()}::${track.size || 0}`;
}

function getDuplicateKeyFromImportedTrack(track) {
  const sourceName = track.originalFileName || `${track.title || "untitled-track"}-${track.artist || "unknown-artist"}`;
  return `${String(sourceName).toLowerCase()}::${Number(track.size) || 0}`;
}

function getAudioDuration(file) {
  return new Promise((resolve) => {
    const previewAudio = document.createElement("audio");
    const previewUrl = URL.createObjectURL(file);
    let settled = false;

    const cleanup = () => {
      URL.revokeObjectURL(previewUrl);
      previewAudio.src = "";
    };

    const finish = (duration) => {
      if (settled) {
        return;
      }

      settled = true;
      cleanup();
      resolve(duration);
    };

    previewAudio.preload = "metadata";
    previewAudio.src = previewUrl;
    previewAudio.onloadedmetadata = () => {
      if (Number.isFinite(previewAudio.duration) && previewAudio.duration > 0) {
        finish(Math.round(previewAudio.duration));
        return;
      }

      try {
        previewAudio.currentTime = Number.MAX_SAFE_INTEGER;
      } catch (error) {
        console.error(error);
        finish(0);
      }
    };
    previewAudio.ondurationchange = () => {
      if (Number.isFinite(previewAudio.duration) && previewAudio.duration > 0) {
        finish(Math.round(previewAudio.duration));
      }
    };
    previewAudio.onerror = () => {
      finish(0);
    };
  });
}

async function buildTrackRecord(file, index) {
  const fallbackMeta = parseFileName(file.name);
  const embeddedMeta = await extractEmbeddedMetadata(file);
  const duration = await getAudioDuration(file);

  return {
    id: createId("track"),
    userId: state.currentUser.id,
    title: embeddedMeta.title || fallbackMeta.title,
    artist: embeddedMeta.artist || fallbackMeta.artist,
    album: embeddedMeta.album || "Local Files",
    duration,
    size: file.size,
    mimeType: file.type || "audio/mpeg",
    liked: false,
    createdAt: Date.now() + index,
    originalFileName: file.name,
    coverArtDataUrl: embeddedMeta.coverArtDataUrl || "",
    fileBlob: file
  };
}

async function handleFileUpload(files) {
  const audioFiles = files.filter(isAudioFile);

  if (!state.currentUser || !audioFiles.length) {
    if (files.length) {
      showToast("Only audio files can be uploaded.");
    }
    return;
  }

  state.isUploading = true;
  uploadButton.textContent = "Adding...";
  render();

  try {
    const trackRecords = [];
    const existingKeys = new Set(state.tracks.map(getDuplicateKeyFromTrack));
    const batchKeys = new Set();
    let duplicateCount = 0;

    for (let index = 0; index < audioFiles.length; index += 1) {
      const file = audioFiles[index];
      const duplicateKey = getDuplicateKeyFromFile(file);

      if (existingKeys.has(duplicateKey) || batchKeys.has(duplicateKey)) {
        duplicateCount += 1;
        continue;
      }

      const track = await buildTrackRecord(file, trackRecords.length);
      trackRecords.push(track);
      batchKeys.add(duplicateKey);
    }

    if (!trackRecords.length) {
      showToast(
        duplicateCount === 1
          ? "That song is already in your library."
          : "All selected songs are already in your library."
      );
      return;
    }

    await saveTracks(trackRecords);
    await loadUserLibrary();

    if (!state.currentTrackId && trackRecords[0]) {
      state.currentTrackId = trackRecords[0].id;
    }

    setCurrentView("all-songs");
    render();
    showToast(
      `${trackRecords.length} song${trackRecords.length === 1 ? "" : "s"} saved to your library.` +
      (duplicateCount
        ? ` ${duplicateCount} duplicate${duplicateCount === 1 ? "" : "s"} skipped.`
        : "")
    );
  } catch (error) {
    console.error(error);
    showToast("Could not save those songs. Try smaller files or fewer at once.");
  } finally {
    state.isUploading = false;
    uploadButton.textContent = "Add Songs";
    render();
  }
}

async function toggleLikeTrack(trackId) {
  const track = state.tracks.find((item) => item.id === trackId);

  if (!track) {
    return;
  }

  const updatedTrack = {
    ...track,
    liked: !track.liked
  };

  await saveTrack(updatedTrack);
  const targetIndex = state.tracks.findIndex((item) => item.id === trackId);
  state.tracks.splice(targetIndex, 1, updatedTrack);

  if (state.currentView === "liked" && !updatedTrack.liked && state.currentTrackId === trackId && audio.paused) {
    state.currentTrackId = null;
  }

  render();
  showToast(updatedTrack.liked ? "Added to liked songs." : "Removed from liked songs.");
}

function openCreatePlaylistModal(trackId = null) {
  state.pendingNewPlaylistTrackId = trackId;
  playlistNameInput.value = "";
  closeModal(playlistPickerModal);
  openModal(createPlaylistModal);
  window.setTimeout(() => {
    playlistNameInput.focus();
  }, 0);
}

function openPlaylistPicker(trackId) {
  state.playlistPickerTrackId = trackId;
  renderPlaylistPicker();
  openModal(playlistPickerModal);
}

function openEditTrackModal(trackId) {
  const track = state.tracks.find((item) => item.id === trackId);

  if (!track) {
    return;
  }

  state.editingTrackId = trackId;
  editTitleInput.value = track.title;
  editArtistInput.value = track.artist;
  editAlbumInput.value = track.album;
  state.editingCoverArtDataUrl = track.coverArtDataUrl || "";
  state.editingCoverFileName = "";
  state.editingCoverFile = null;
  revokeEditCoverPreviewUrl();
  editCoverInput.value = "";
  renderEditCoverPreview();
  renderEditCoverStatus();
  openModal(editTrackModal);
  editTitleInput.focus();
}

async function updateRecentTracks(trackId) {
  const recentTrackIds = [
    trackId,
    ...getRecentTrackIds().filter((id) => id !== trackId)
  ].slice(0, 20);

  await updateCurrentUser({ recentTrackIds });
}

async function saveTrackEdits() {
  const track = state.tracks.find((item) => item.id === state.editingTrackId);

  if (!track) {
    return;
  }

  let coverArtDataUrl = state.editingCoverArtDataUrl || "";
  const selectedCoverFile = editCoverInput.files?.[0] ?? state.editingCoverFile;

  if (selectedCoverFile) {
    try {
      coverArtDataUrl = await blobToDataUrl(selectedCoverFile);
    } catch (error) {
      console.error(error);
      showToast("Could not save that cover image.");
      return;
    }
  }

  const updatedTrack = {
    ...track,
    title: editTitleInput.value.trim() || track.title,
    artist: editArtistInput.value.trim() || "Unknown Artist",
    album: editAlbumInput.value.trim() || "Local Files",
    coverArtDataUrl
  };

  await saveTrack(updatedTrack);
  await loadUserLibrary();
  closeModal(editTrackModal);
  resetEditTrackState();
  render();
  showToast("Song details updated.");
}

async function deleteTrackAndCleanup(trackId) {
  const track = state.tracks.find((item) => item.id === trackId);

  if (!track) {
    return;
  }

  const confirmed = window.confirm(`Delete "${track.title}" from your library?`);
  if (!confirmed) {
    return;
  }

  const affectedPlaylists = state.playlists
    .filter((playlist) => playlist.trackIds.includes(trackId))
    .map((playlist) => ({
      ...playlist,
      trackIds: playlist.trackIds.filter((id) => id !== trackId)
    }));

  if (affectedPlaylists.length) {
    await savePlaylists(affectedPlaylists);
  }

  await deleteTrackById(trackId);

  const playbackUrl = playbackUrlCache.get(trackId);
  if (playbackUrl) {
    URL.revokeObjectURL(playbackUrl);
    playbackUrlCache.delete(trackId);
  }

  if (state.currentTrackId === trackId) {
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    state.currentTrackId = null;
  }

  if (getRecentTrackIds().includes(trackId)) {
    await updateCurrentUser({
      recentTrackIds: getRecentTrackIds().filter((id) => id !== trackId)
    });
  }

  await loadUserLibrary();
  closeModal(editTrackModal);
  resetEditTrackState();
  render();
  showToast("Song deleted.");
}

async function deleteCurrentPlaylist() {
  const playlist = getCurrentPlaylist();

  if (!playlist) {
    return;
  }

  const confirmed = window.confirm(`Delete playlist "${playlist.name}"?`);
  if (!confirmed) {
    return;
  }

  await deletePlaylistById(playlist.id);
  setCurrentView("home");
  await loadUserLibrary();
  render();
  showToast("Playlist deleted.");
}

async function renameCurrentPlaylist() {
  const playlist = getCurrentPlaylist();

  if (!playlist) {
    return;
  }

  const nextName = window.prompt("Rename playlist", playlist.name)?.trim();

  if (!nextName || nextName === playlist.name) {
    return;
  }

  await savePlaylist({
    ...playlist,
    name: nextName
  });

  await loadUserLibrary();
  render();
  showToast("Playlist renamed.");
}

async function exportLibraryBackup() {
  if (!state.currentUser || !state.tracks.length) {
    return;
  }

  try {
    const exportTracks = [];

    for (const track of state.tracks) {
      exportTracks.push({
        id: track.id,
        title: track.title,
        artist: track.artist,
        album: track.album,
        duration: track.duration,
        size: track.size,
        mimeType: track.mimeType,
        liked: track.liked,
        createdAt: track.createdAt,
        originalFileName: track.originalFileName || "",
        coverArtDataUrl: track.coverArtDataUrl || "",
        fileDataUrl: await blobToDataUrl(track.fileBlob)
      });
    }

    const payload = {
      version: 1,
      exportedAt: Date.now(),
      user: {
        username: state.currentUser.username,
        recentTrackIds: getRecentTrackIds()
      },
      tracks: exportTracks,
      playlists: state.playlists.map((playlist) => ({
        id: playlist.id,
        name: playlist.name,
        trackIds: playlist.trackIds,
        createdAt: playlist.createdAt
      }))
    };

    const blob = new Blob([JSON.stringify(payload)], { type: "application/json" });
    const downloadUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const safeUsername = state.currentUser.username.replace(/[^a-z0-9-_]/gi, "_").toLowerCase();
    const dateSuffix = new Date().toISOString().slice(0, 10);

    link.href = downloadUrl;
    link.download = `carrot-${safeUsername}-${dateSuffix}.json`;
    link.click();

    setTimeout(() => {
      URL.revokeObjectURL(downloadUrl);
    }, 0);

    showToast("Library backup downloaded.");
  } catch (error) {
    console.error(error);
    showToast("Backup failed. Try again.");
  }
}

async function importLibraryBackup(file) {
  if (!state.currentUser || !file) {
    return;
  }

  try {
    const text = await file.text();
    const payload = JSON.parse(text);

    if (!payload || !Array.isArray(payload.tracks) || !Array.isArray(payload.playlists)) {
      throw new Error("Invalid backup format.");
    }

    const existingTrackKeyMap = new Map(
      state.tracks.map((track) => [getDuplicateKeyFromTrack(track), track.id])
    );
    const sourceTrackIdMap = new Map();
    const importedTracks = [];
    let duplicateCount = 0;

    payload.tracks.forEach((track, index) => {
      const normalizedTrack = {
        id: track.id || createId("track"),
        userId: state.currentUser.id,
        title: track.title || "Untitled Track",
        artist: track.artist || "Unknown Artist",
        album: track.album || "Local Files",
        duration: Number(track.duration) || 0,
        size: Number(track.size) || 0,
        mimeType: track.mimeType || "audio/mpeg",
        liked: Boolean(track.liked),
        createdAt: Number(track.createdAt) || Date.now() + index,
        originalFileName: track.originalFileName || "",
        coverArtDataUrl: track.coverArtDataUrl || "",
        fileBlob: dataUrlToBlob(track.fileDataUrl)
      };
      const sourceTrackId = track.id || normalizedTrack.id;
      const duplicateKey = getDuplicateKeyFromImportedTrack(track);
      const existingTrackId = existingTrackKeyMap.get(duplicateKey);

      if (existingTrackId) {
        duplicateCount += 1;
        sourceTrackIdMap.set(sourceTrackId, existingTrackId);
        return;
      }

      importedTracks.push(normalizedTrack);
      existingTrackKeyMap.set(duplicateKey, normalizedTrack.id);
      sourceTrackIdMap.set(sourceTrackId, normalizedTrack.id);
    });

    const importedPlaylists = payload.playlists.map((playlist) => ({
      id: playlist.id || createId("playlist"),
      userId: state.currentUser.id,
      name: playlist.name || "Imported Playlist",
      trackIds: Array.isArray(playlist.trackIds)
        ? [...new Set(playlist.trackIds
          .map((trackId) => sourceTrackIdMap.get(trackId))
          .filter(Boolean))]
        : [],
      createdAt: Number(playlist.createdAt) || Date.now()
    }));
    const backupRecentTrackIds = Array.isArray(payload.user?.recentTrackIds) ? payload.user.recentTrackIds : null;
    const importedRecentTrackIds = backupRecentTrackIds
      ? backupRecentTrackIds
        .map((trackId) => sourceTrackIdMap.get(trackId))
        .filter((trackId, index, list) => Boolean(trackId) && list.indexOf(trackId) === index)
        .slice(0, 20)
      : null;

    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    state.currentTrackId = null;
    clearPlaybackCache();

    if (importedTracks.length) {
      await saveTracks(importedTracks);
    }

    if (importedPlaylists.length) {
      await savePlaylists(importedPlaylists);
    }

    if (importedRecentTrackIds) {
      await updateCurrentUser({ recentTrackIds: importedRecentTrackIds });
    }

    await loadUserLibrary();
    setCurrentView("all-songs");
    render();

    const trackMessage = importedTracks.length
      ? ` ${importedTracks.length} song${importedTracks.length === 1 ? "" : "s"} added.`
      : duplicateCount
        ? " No new songs were added."
        : "";
    const playlistMessage = importedPlaylists.length
      ? ` ${importedPlaylists.length} playlist${importedPlaylists.length === 1 ? "" : "s"} restored.`
      : "";
    const duplicateMessage = duplicateCount
      ? ` ${duplicateCount} duplicate${duplicateCount === 1 ? "" : "s"} skipped.`
      : "";

    showToast(`Library import complete.${trackMessage}${playlistMessage}${duplicateMessage}`);
  } catch (error) {
    console.error(error);
    showToast("Import failed. Use a Carrot backup file.");
  }
}

async function createPlaylist(name) {
  const trimmedName = name.trim();

  if (!trimmedName || !state.currentUser) {
    return;
  }

  const playlist = {
    id: createId("playlist"),
    userId: state.currentUser.id,
    name: trimmedName,
    trackIds: state.pendingNewPlaylistTrackId ? [state.pendingNewPlaylistTrackId] : [],
    createdAt: Date.now()
  };

  await savePlaylist(playlist);
  await loadUserLibrary();
  setCurrentView(`playlist:${playlist.id}`);
  closeModal(createPlaylistModal);
  closeModal(playlistPickerModal);
  state.pendingNewPlaylistTrackId = null;
  state.playlistPickerTrackId = null;
  render();
  showToast(`Playlist "${trimmedName}" created.`);
}

async function toggleTrackInPlaylist(playlistId, trackId) {
  const playlist = state.playlists.find((item) => item.id === playlistId);

  if (!playlist) {
    return;
  }

  const hasTrack = playlist.trackIds.includes(trackId);
  const updatedPlaylist = {
    ...playlist,
    trackIds: hasTrack
      ? playlist.trackIds.filter((id) => id !== trackId)
      : [...playlist.trackIds, trackId]
  };

  await savePlaylist(updatedPlaylist);
  await loadUserLibrary();
  render();
  renderPlaylistPicker();
  showToast(hasTrack ? `Removed from ${playlist.name}.` : `Added to ${playlist.name}.`);
}

async function reorderCurrentPlaylistTrack(sourceTrackId, targetTrackId) {
  const playlist = getCurrentPlaylist();

  if (!playlist || sourceTrackId === targetTrackId) {
    return;
  }

  const nextTrackIds = [...playlist.trackIds];
  const sourceIndex = nextTrackIds.indexOf(sourceTrackId);
  const targetIndex = nextTrackIds.indexOf(targetTrackId);

  if (sourceIndex === -1 || targetIndex === -1) {
    return;
  }

  const [movedTrackId] = nextTrackIds.splice(sourceIndex, 1);
  const insertIndex = sourceIndex < targetIndex ? targetIndex - 1 : targetIndex;
  nextTrackIds.splice(insertIndex, 0, movedTrackId);

  await savePlaylist({
    ...playlist,
    trackIds: nextTrackIds
  });

  await loadUserLibrary();
  render();
  showToast("Playlist order updated.");
}

async function getTrackSourceUrl(track) {
  if (playbackUrlCache.has(track.id)) {
    return playbackUrlCache.get(track.id);
  }

  if (!track.fileBlob) {
    throw new Error("Track file is missing.");
  }

  const playbackUrl = URL.createObjectURL(track.fileBlob);
  playbackUrlCache.set(track.id, playbackUrl);
  return playbackUrl;
}

async function playTrack(trackId) {
  const track = state.tracks.find((item) => item.id === trackId);

  if (!track) {
    return;
  }

  if (state.currentTrackId === trackId) {
    if (!audio.paused) {
      audio.pause();
      render();
      return;
    }

    try {
      await audio.play();
    } catch (error) {
      console.error(error);
      showToast("Playback was blocked. Press play again.");
    }

    render();
    return;
  }

  try {
    const playbackUrl = await getTrackSourceUrl(track);
    state.currentTrackId = trackId;
    audio.src = playbackUrl;
    audio.currentTime = 0;
    await audio.play();
    await updateRecentTracks(trackId);
    render();
  } catch (error) {
    console.error(error);
    showToast("Could not play this track.");
  }
}

function playRelative(direction) {
  const queue = getQueueTracks();

  if (!queue.length) {
    return;
  }

  if (state.shuffleEnabled && queue.length > 1) {
    const options = queue.filter((track) => track.id !== state.currentTrackId);
    const nextTrack = options[Math.floor(Math.random() * options.length)] ?? queue[0];
    playTrack(nextTrack.id);
    return;
  }

  const currentIndex = queue.findIndex((track) => track.id === state.currentTrackId);
  let nextIndex;

  if (currentIndex === -1) {
    nextIndex = 0;
  } else if (direction > 0) {
    if (currentIndex === queue.length - 1) {
      if (state.repeatMode === "all") {
        nextIndex = 0;
      } else {
        audio.pause();
        audio.currentTime = 0;
        renderPlayer();
        return;
      }
    } else {
      nextIndex = currentIndex + 1;
    }
  } else {
    nextIndex = currentIndex <= 0 ? 0 : currentIndex - 1;
  }

  playTrack(queue[nextIndex].id);
}

function cycleRepeatMode() {
  const repeatModes = ["off", "all", "one"];
  const currentIndex = repeatModes.indexOf(state.repeatMode);
  state.repeatMode = repeatModes[(currentIndex + 1) % repeatModes.length];
  renderPlayer();
}

async function handleAuthSubmit(event) {
  event.preventDefault();

  const username = authUsername.value.trim();
  const password = authPassword.value.trim();

  if (username.length < 3) {
    authHint.textContent = "Username must be at least 3 characters.";
    return;
  }

  if (password.length < 4) {
    authHint.textContent = "Password must be at least 4 characters.";
    return;
  }

  const usernameKey = normalizeUsername(username);
  const passwordHash = buildPasswordHash(password);

  try {
    if (state.authMode === "register") {
      const existingUser = await getUserByUsername(usernameKey);

      if (existingUser) {
        authHint.textContent = "That username already exists on this browser.";
        return;
      }

      const newUser = {
        id: createId("user"),
        username,
        usernameKey,
        passwordHash,
        recentTrackIds: [],
        createdAt: Date.now()
      };

      await saveUser(newUser);
      await activateUser(newUser);
      return;
    }

    const user = await getUserByUsername(usernameKey);

    if (!user || user.passwordHash !== passwordHash) {
      authHint.textContent = "Username or password did not match.";
      return;
    }

    await activateUser(user);
  } catch (error) {
    console.error(error);
    authHint.textContent = "Local storage could not be opened. Reload and try again.";
  }
}

async function restoreSession() {
  const savedUserId = localStorage.getItem(SESSION_KEY);

  if (!savedUserId) {
    authOverlay.classList.remove("hidden");
    render();
    return;
  }

  try {
    const user = await getUserById(savedUserId);

    if (!user) {
      resetToSignedOutState();
      return;
    }

    await activateUser(user);
  } catch (error) {
    console.error(error);
    authOverlay.classList.remove("hidden");
    render();
  }
}

navMenu.addEventListener("click", (event) => {
  const button = event.target.closest("[data-view]");

  if (!button) {
    return;
  }

  setCurrentView(button.dataset.view);
  render();
});

playlistMenu.addEventListener("click", (event) => {
  const button = event.target.closest("[data-playlist-view]");

  if (!button) {
    return;
  }

  setCurrentView(`playlist:${button.dataset.playlistView}`);
  render();
});

collectionGrid.addEventListener("click", (event) => {
  const openButton = event.target.closest("[data-collection-open]");
  const card = event.target.closest("[data-collection-kind]");
  const target = openButton ?? card;

  if (!target) {
    return;
  }

  const kind = target.dataset.collectionKind ?? card?.dataset.collectionKind;
  const id = target.dataset.collectionId ?? openButton?.dataset.collectionOpen;

  if (kind === "playlist") {
    setCurrentView(`playlist:${id}`);
  } else {
    setCurrentView(id);
  }

  render();
});

collectionGrid.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" && event.key !== " ") {
    return;
  }

  const card = event.target.closest("[data-collection-kind]");

  if (!card) {
    return;
  }

  event.preventDefault();

  if (card.dataset.collectionKind === "playlist") {
    setCurrentView(`playlist:${card.dataset.collectionId}`);
  } else {
    setCurrentView(card.dataset.collectionId);
  }

  render();
});

queueList.addEventListener("click", async (event) => {
  const queueButton = event.target.closest("[data-queue-play]");

  if (!queueButton) {
    return;
  }

  await playTrack(queueButton.dataset.queuePlay);
});

trackList.addEventListener("click", async (event) => {
  const actionButton = event.target.closest("[data-action]");

  if (actionButton) {
    const { action, trackId } = actionButton.dataset;

    if (action === "play") {
      await playTrack(trackId);
      return;
    }

    if (action === "like") {
      await toggleLikeTrack(trackId);
      return;
    }

    if (action === "playlist") {
      openPlaylistPicker(trackId);
      return;
    }

    if (action === "edit") {
      openEditTrackModal(trackId);
      return;
    }

    if (action === "remove-from-playlist") {
      const playlist = getCurrentPlaylist();
      if (playlist) {
        await toggleTrackInPlaylist(playlist.id, trackId);
      }
      return;
    }
  }

  const emptyAction = event.target.closest("[data-empty-action]");

  if (emptyAction) {
    if (emptyAction.dataset.emptyAction === "upload") {
      triggerUpload();
    } else {
      setCurrentView("all-songs");
      render();
    }
    return;
  }

  const trackRow = event.target.closest("[data-track-id]");

  if (trackRow) {
    await playTrack(trackRow.dataset.trackId);
  }
});

trackList.addEventListener("keydown", async (event) => {
  if (event.key !== "Enter" && event.key !== " ") {
    return;
  }

  const trackRow = event.target.closest("[data-track-id]");

  if (!trackRow) {
    return;
  }

  event.preventDefault();
  await playTrack(trackRow.dataset.trackId);
});

trackList.addEventListener("dragstart", (event) => {
  if (!isPlaylistReorderEnabled()) {
    return;
  }

  const trackRow = event.target.closest(".track-row[draggable='true']");

  if (!trackRow) {
    return;
  }

  clearTrackDragState();
  state.dragTrackId = trackRow.dataset.trackId;
  trackRow.classList.add("dragging");

  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", trackRow.dataset.trackId);
  }
});

trackList.addEventListener("dragover", (event) => {
  if (!isPlaylistReorderEnabled()) {
    return;
  }

  const trackRow = event.target.closest(".track-row[draggable='true']");

  if (!trackRow || trackRow.dataset.trackId === state.dragTrackId) {
    return;
  }

  event.preventDefault();

  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = "move";
  }

  trackList.querySelectorAll(".track-row.drag-target").forEach((row) => {
    row.classList.remove("drag-target");
  });
  trackRow.classList.add("drag-target");
});

trackList.addEventListener("drop", async (event) => {
  if (!isPlaylistReorderEnabled()) {
    return;
  }

  const trackRow = event.target.closest(".track-row[draggable='true']");

  if (!trackRow) {
    return;
  }

  event.preventDefault();
  const sourceTrackId = state.dragTrackId || event.dataTransfer?.getData("text/plain");
  const targetTrackId = trackRow.dataset.trackId;

  clearTrackDragState();

  if (!sourceTrackId || sourceTrackId === targetTrackId) {
    return;
  }

  await reorderCurrentPlaylistTrack(sourceTrackId, targetTrackId);
});

trackList.addEventListener("dragend", () => {
  clearTrackDragState();
});

searchInput.addEventListener("input", (event) => {
  state.searchTerm = event.target.value;
  render();
});

sortSelect.addEventListener("change", (event) => {
  if (event.target.value === "playlist" && !getCurrentPlaylist()) {
    state.sortMode = "recent";
    render();
    showToast("Playlist order is available inside playlists.");
    return;
  }

  state.sortMode = event.target.value;
  render();
});

filterSelect.addEventListener("change", (event) => {
  state.filterMode = event.target.value;
  render();
});

uploadButton.addEventListener("click", () => {
  triggerUpload();
});

exportButton.addEventListener("click", async () => {
  await exportLibraryBackup();
});

importButton.addEventListener("click", () => {
  if (state.currentUser) {
    importInput.click();
  }
});

createPlaylistButton.addEventListener("click", () => {
  openCreatePlaylistModal();
});

createPlaylistSidebarButton.addEventListener("click", () => {
  openCreatePlaylistModal();
});

themeSelect.addEventListener("change", (event) => {
  applyTheme(event.target.value);
});

shortcutsButton.addEventListener("click", () => {
  openShortcutsModal();
});

installButton.addEventListener("click", async () => {
  await installApp();
});

logoutButton.addEventListener("click", () => {
  resetToSignedOutState();
  showToast("Logged out.");
});

fileInput.addEventListener("change", async (event) => {
  const files = Array.from(event.target.files || []);
  event.target.value = "";
  await handleFileUpload(files);
});

importInput.addEventListener("change", async (event) => {
  const file = event.target.files?.[0] ?? null;
  event.target.value = "";
  await importLibraryBackup(file);
});

playPauseButton.addEventListener("click", () => {
  const queue = getQueueTracks();

  if (!queue.length) {
    return;
  }

  const targetTrackId = state.currentTrackId ?? queue[0].id;
  playTrack(targetTrackId);
});

prevButton.addEventListener("click", () => {
  playRelative(-1);
});

nextButton.addEventListener("click", () => {
  playRelative(1);
});

shuffleButton.addEventListener("click", () => {
  state.shuffleEnabled = !state.shuffleEnabled;
  renderPlayer();
});

repeatButton.addEventListener("click", () => {
  cycleRepeatMode();
});

progressRange.addEventListener("input", (event) => {
  const duration = audio.duration;

  if (!Number.isFinite(duration) || duration <= 0) {
    return;
  }

  const progressValue = Number(event.target.value) / 1000;
  audio.currentTime = duration * progressValue;
  renderPlayer();
});

volumeRange.addEventListener("input", (event) => {
  const volume = Number(event.target.value);
  audio.volume = volume / 100;
  setRangeProgress(volumeRange, volume);
});

audio.addEventListener("timeupdate", () => {
  renderPlayer();
});

audio.addEventListener("play", () => {
  render();
});

audio.addEventListener("pause", () => {
  render();
});

audio.addEventListener("loadedmetadata", () => {
  renderPlayer();
});

audio.addEventListener("ended", () => {
  if (state.repeatMode === "one" && state.currentTrackId) {
    audio.currentTime = 0;
    audio.play().catch(() => {
      showToast("Playback was blocked. Press play again.");
    });
    return;
  }

  playRelative(1);
});

authForm.addEventListener("submit", handleAuthSubmit);

authTabButtons.forEach((button) => {
  button.addEventListener("click", () => {
    state.authMode = button.dataset.authMode;
    updateAuthCopy();
  });
});

createPlaylistForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  await createPlaylist(playlistNameInput.value);
});

editTrackForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  await saveTrackEdits();
});

async function handleEditCoverSelection(file) {
  if (!file) {
    renderEditCoverStatus();
    return;
  }

  if (!file.type.startsWith("image/")) {
    showToast("Choose an image file for the cover.");
    editCoverInput.value = "";
    renderEditCoverStatus();
    return;
  }

  try {
    state.editingCoverFileName = file.name;
    state.editingCoverFile = file;
    revokeEditCoverPreviewUrl();
    state.editingCoverPreviewUrl = URL.createObjectURL(file);
    renderEditCoverPreview();
    renderEditCoverStatus();
    showToast("Cover selected. Save changes to apply it.");
  } catch (error) {
    console.error(error);
    showToast("Could not read that cover image.");
  }
}

editCoverInput.addEventListener("change", async (event) => {
  await handleEditCoverSelection(event.target.files?.[0] ?? null);
});

editCoverInput.addEventListener("input", async (event) => {
  await handleEditCoverSelection(event.target.files?.[0] ?? null);
});

clearCoverButton.addEventListener("click", () => {
  state.editingCoverArtDataUrl = "";
  state.editingCoverFileName = "";
  state.editingCoverFile = null;
  revokeEditCoverPreviewUrl();
  editCoverInput.value = "";
  renderEditCoverPreview();
  renderEditCoverStatus();
});

deleteTrackButton.addEventListener("click", async () => {
  await deleteTrackAndCleanup(state.editingTrackId);
});

playlistPickerList.addEventListener("click", async (event) => {
  const toggleButton = event.target.closest("[data-playlist-toggle]");

  if (toggleButton) {
    await toggleTrackInPlaylist(toggleButton.dataset.playlistToggle, state.playlistPickerTrackId);
    return;
  }

  const createButton = event.target.closest("[data-picker-action='create']");
  if (createButton) {
    openCreatePlaylistModal(state.playlistPickerTrackId);
  }
});

document.querySelectorAll("[data-close-modal]").forEach((button) => {
  button.addEventListener("click", () => {
    const modalId = button.dataset.closeModal;
    const modal = document.querySelector(`#${modalId}`);
    if (modal) {
      closeModal(modal);
    }

    if (modalId === "createPlaylistModal") {
      state.pendingNewPlaylistTrackId = null;
    }

    if (modalId === "playlistPickerModal") {
      state.playlistPickerTrackId = null;
    }

    if (modalId === "editTrackModal") {
      resetEditTrackState();
    }
  });
});

[createPlaylistModal, playlistPickerModal, editTrackModal, shortcutsModal].forEach((modal) => {
  modal.addEventListener("click", (event) => {
    if (event.target === modal) {
      closeModal(modal);

      if (modal === createPlaylistModal) {
        state.pendingNewPlaylistTrackId = null;
      }

      if (modal === playlistPickerModal) {
        state.playlistPickerTrackId = null;
      }

      if (modal === editTrackModal) {
        resetEditTrackState();
      }
    }
  });
});

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  state.installPromptEvent = event;
  updateInstallButton();
});

window.addEventListener("appinstalled", () => {
  state.installPromptEvent = null;
  updateInstallButton();
  showToast("Carrot installed.");
});

window.addEventListener("dragenter", (event) => {
  if (!state.currentUser || !dragHasFiles(event.dataTransfer)) {
    return;
  }

  event.preventDefault();
  dragDepth += 1;
  showDropOverlay();
});

window.addEventListener("dragover", (event) => {
  if (!state.currentUser || !dragHasFiles(event.dataTransfer)) {
    return;
  }

  event.preventDefault();
  showDropOverlay();
});

window.addEventListener("dragleave", (event) => {
  if (!state.currentUser || !dragHasFiles(event.dataTransfer)) {
    return;
  }

  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) {
    hideDropOverlay();
  }
});

window.addEventListener("drop", async (event) => {
  if (!state.currentUser) {
    return;
  }

  event.preventDefault();
  dragDepth = 0;
  hideDropOverlay();

  const files = Array.from(event.dataTransfer?.files || []);
  if (files.length) {
    await handleFileUpload(files);
  }
});

window.addEventListener("keydown", async (event) => {
  if (event.key === "Escape" && !shortcutsModal.classList.contains("hidden")) {
    closeModal(shortcutsModal);
    return;
  }

  const target = event.target;
  const typingInField = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;

  if (typingInField) {
    return;
  }

  if (event.key === "?") {
    event.preventDefault();
    openShortcutsModal();
    return;
  }

  if (event.key === "/" && !event.shiftKey) {
    event.preventDefault();
    searchInput.focus();
    searchInput.select();
    return;
  }

  if (event.code === "Space") {
    event.preventDefault();
    const queue = getQueueTracks();
    if (queue.length) {
      const targetTrackId = state.currentTrackId ?? queue[0].id;
      playTrack(targetTrackId);
    }
  }

  if (event.code === "ArrowRight") {
    playRelative(1);
  }

  if (event.code === "ArrowLeft") {
    playRelative(-1);
  }

  if (event.code === "KeyL" && state.currentTrackId) {
    event.preventDefault();
    await toggleLikeTrack(state.currentTrackId);
  }

  if (event.code === "KeyS") {
    event.preventDefault();
    state.shuffleEnabled = !state.shuffleEnabled;
    renderPlayer();
  }

  if (event.code === "KeyR") {
    event.preventDefault();
    cycleRepeatMode();
  }

  if (event.code === "KeyT") {
    event.preventDefault();
    cycleTheme();
  }
});

window.addEventListener("beforeunload", () => {
  clearPlaybackCache();
});

setRangeProgress(progressRange, 0);
setRangeProgress(volumeRange, Number(volumeRange.value));
applyTheme(state.theme, { silent: true });
updateInstallButton();
updateAuthCopy();
render();
registerServiceWorker();
restoreSession();
