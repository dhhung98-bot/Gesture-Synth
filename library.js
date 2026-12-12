const get = (id) => document.getElementById(id);
export const songs = JSON.parse(localStorage.getItem("gs-songs") || "[]");
export let active;
export function save() {
  try {
    localStorage.setItem("gs-songs", JSON.stringify(songs));
  } catch {
    warn(
      "Browser storage is full. Your latest changes may only last this session.",
    );
  }
}
function warn(text) {
  get("storage-error").hidden = false;
  get("storage-error").textContent = text;
}
function files(operation) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("gesture-synth-audio", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("files");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction("files", "readwrite");
      const result = operation(tx.objectStore("files"));
      tx.oncomplete = () => resolve(result.result);
      tx.onabort = () => reject(tx.error);
      db.close();
    };
  });
}
export function remember(id, title, file) {
  active = songs.find((song) => song.id === id);
  if (!active) {
    active = {
      id,
      title,
      playlist: "",
      best: 0,
      combo: 0,
      history: [],
      edits: [],
    };
    songs.push(active);
  }
  active.last = Date.now();
  if (file)
    files((store) => store.put(file, id)).catch(() =>
      warn(
        "Couldn’t store the audio. Reimport the same file to reopen its lesson.",
      ),
    );
  save();
  return active;
}
export function detach() {
  active = null;
}
export function renderLibrary() {
  const filter = get("filter");
  const previous = filter.value;
  filter.replaceChildren(
    new Option("All songs", ""),
    new Option("Favourites", "star"),
  );
  for (const name of new Set(
    songs.map((song) => song.playlist).filter(Boolean),
  )) {
    filter.add(new Option(name, "list:" + name));
  }
  filter.value = previous;
  if (filter.selectedIndex < 0) filter.selectedIndex = 0;
  const sorted = [...songs].sort((a, b) => b.last - a.last);
  const visible = sorted.filter(
    (song) =>
      song.title.toLowerCase().includes(get("search").value.toLowerCase()) &&
      (!filter.value ||
        (filter.value === "star"
          ? song.star
          : filter.value === "list:" + song.playlist)),
  );
  for (const [id, list] of [
    ["songs", visible],
    ["recent", sorted.slice(0, 3)],
  ]) {
    const container = get(id);
    container.replaceChildren();
    if (!list.length)
      container.textContent = songs.length
        ? "No matching songs."
        : "Load a song in Learn to start your library.";
    for (const song of list) {
      const card = document.createElement("article");
      card.innerHTML =
        '<button class="open"><span class="art">♫</span><b></b></button><p></p>';
      if (song.id.startsWith("yt:")) {
        const image = document.createElement("img");
        image.alt = "";
        image.src =
          "https://i.ytimg.com/vi/" + song.id.slice(3) + "/mqdefault.jpg";
        card.querySelector(".art").replaceChildren(image);
      }
      card.querySelector("b").textContent = song.title;
      card.querySelector("p").textContent =
        "Best " +
        song.best +
        " · " +
        song.combo +
        " combo · " +
        new Date(song.last).toLocaleDateString();
      card.querySelector(".open").onclick = async () => {
        try {
          const file = song.id.startsWith("file:")
            ? await files((store) => store.get(song.id))
            : null;
          if (song.id.startsWith("file:") && !file) throw new Error();
          location.hash = "learn";
          document.dispatchEvent(
            new CustomEvent("open-song", { detail: { song, file } }),
          );
        } catch {
          warn("Reimport the original audio file to use its saved cues.");
        }
      };
      if (id === "songs") {
        const actions = document.createElement("div");
        actions.className = "row";
        function action(label, fn) {
          const button = document.createElement("button");
          button.textContent = label;
          button.onclick = () => {
            fn();
            save();
            renderLibrary();
          };
          actions.append(button);
        }
        action(
          song.star ? "★ Favourite" : "☆ Favourite",
          () => (song.star = !song.star),
        );
        action(song.playlist || "+ Playlist", () => {
          const value = prompt(
            "Playlist name (empty to remove)",
            song.playlist,
          );
          if (value !== null) song.playlist = value.trim();
        });
        action("Remove", () => {
          if (!confirm("Remove this song and its practice history?")) return;
          songs.splice(songs.indexOf(song), 1);
          if (song === active) document.dispatchEvent(new Event("clear-song"));
          if (song.id.startsWith("file:"))
            files((store) => store.delete(song.id)).catch(() =>
              warn("Couldn’t clear the stored audio."),
            );
        });
        card.append(actions);
        if (song.history.length || song.edits.length) {
          const details = document.createElement("details");
          details.innerHTML = "<summary>Practice & edits</summary>";
          for (const line of [...song.history, ...song.edits]) {
            const p = document.createElement("p");
            p.textContent = line;
            details.append(p);
          }
          card.append(details);
        }
      }
      container.append(card);
    }
  }
}
get("filter").onchange = get("search").oninput = renderLibrary;
