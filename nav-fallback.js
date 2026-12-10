(() => {
  const fallbackNotes = [
    "there are parts of me that only exist because i met you",
    "how do you become a home for people? how do you put them at ease, make them feel at home in the strangest of circumstances",
    "heartbreak expands your capacity to love",
    "the consequences of feeling things so deeply",
    "get lost in tiny worlds",
    "habibi everything okay",
    "i hate that i still dream about you",
    "i made us back into strangers because it was the only way i could heal",
    "don't let it consume you, let it guide you",
    "we were meant to love each other, just not forever",
    "how much is your attention worth?",
    "my first kiss, my first friend, my first pet, my first love, my first teacher",
    "i wanted to prove to you i could be loved",
    "careful, you're losing yourself again",
    "if you ever loved me, never tell me",
    "to expect instant responses from anyone is to hope for them to never be absorbed in their own present. Could any hope be less loving?",
    "discipline as love letter to future self",
    "our aliveness is our erotic nature",
    "my desire is safe. My desire is sacred. My desire is a gift.",
    "no person, place or thing is my protection and safety—only love itself",
    "venus in her highest octave",
    "the softening of the karmic knot",
    "your erotic field carries memory, intention, ancestral echoes, and creative power"
  ];
  const views = {
    home: document.querySelector("#home-view"),
    archive: document.querySelector("#archive-view"),
    about: document.querySelector("#about-view")
  };
  const footer = document.querySelector("#site-footer");
  const dialog = document.querySelector("#share-dialog");
  const archive = document.querySelector("#archive");
  let notesPromise;

  function savedNotes() {
    try {
      const notes = JSON.parse(localStorage.getItem("shared-desires-website-notes") || "[]");
      return Array.isArray(notes) ? notes.filter(note => typeof note.text === "string" && note.text.trim()) : [];
    } catch {
      return [];
    }
  }

  async function loadNotes() {
    if (notesPromise) return notesPromise;
    notesPromise = (async () => {
      const items = [];
      try {
        let page = 1;
        while (page && page <= 10) {
          const url = new URL("https://api.are.na/v3/channels/notes-on-are-na-about-desire/contents");
          url.searchParams.set("per", "100");
          url.searchParams.set("page", String(page));
          const response = await fetch(url);
          if (!response.ok) throw new Error(`Are.na returned ${response.status}`);
          const result = await response.json();
          for (const block of result.data || []) {
            if (block.type !== "Text") continue;
            const text = block.content?.plain || block.content?.markdown || "";
            if (text.trim()) items.push({ text, createdAt: block.created_at, location: block.location || block.metadata?.location || block.metadata?.place || block.user?.location, city: block.city || block.metadata?.city || block.user?.city, country: block.country || block.metadata?.country || block.user?.country, metadata: block.metadata, source: "are.na" });
          }
          page = result.meta?.next_page || null;
        }
      } catch {
        items.push(
          { text: "Chronically online." },
          { text: "I kiss you friendly," },
          { text: "Having a lover is making a quilt out of many small closed-door rituals until the blanket is so big you can sleep under it every night" },
          ...fallbackNotes.map(text => ({ text }))
        );
      }

      const allNotes = [...savedNotes(), ...items];
      for (let index = allNotes.length - 1; index > 0; index -= 1) {
        const swap = Math.floor(Math.random() * (index + 1));
        [allNotes[index], allNotes[swap]] = [allNotes[swap], allNotes[index]];
      }
      const cards = allNotes.map(note => {
        const card = document.createElement("article");
        card.className = "desire-card";
        const content = document.createElement("span");
        content.textContent = note.text.trim();
        card.append(content);
        const rawLocation = note.location || note.metadata?.location || note.metadata?.place || note.user?.location;
        const city = note.city || note.metadata?.city || rawLocation?.city || note.user?.city;
        const country = note.country || note.metadata?.country || rawLocation?.country || note.user?.country;
        let location = typeof city === "string" && city.trim() && typeof country === "string" && country.trim()
          ? `${city.trim()}, ${country.trim()}`
          : typeof rawLocation === "string" && rawLocation.includes(",")
            ? rawLocation.split(",").map(part => part.trim()).filter(Boolean).slice(0, 2).join(", ")
            : note.source === "are.na" ? "Location not recorded" : "Providence, USA";
        const rawTime = note.createdAt || note.created_at || note.metadata?.created_at;
        const parsedTime = rawTime ? new Date(rawTime) : null;
        const day = parsedTime && !Number.isNaN(parsedTime.getTime()) ? String(parsedTime.getUTCDate()).padStart(2, "0") : "";
        const month = parsedTime && !Number.isNaN(parsedTime.getTime()) ? String(parsedTime.getUTCMonth() + 1).padStart(2, "0") : "";
        const year = parsedTime && !Number.isNaN(parsedTime.getTime()) ? String(parsedTime.getUTCFullYear()).slice(-2) : "";
        const time = day ? `${day}.${month}.${year}` : "Date not recorded";
        const meta = document.createElement("span");
        meta.className = "card-meta";
        meta.textContent = `${location} · ${time}`;
        card.append(meta);
        return card;
      });
      archive.replaceChildren(...cards);
      archive.setAttribute("aria-busy", "false");
      const homeCollection = document.querySelector("#home-collection");
      homeCollection.replaceChildren(...allNotes.map(note => {
        const line = document.createElement("span");
        line.textContent = note.text.trim();
        return line;
      }));
    })();
    return notesPromise;
  }

  function showView(name, updateHash = true) {
    views.home.hidden = name !== "home";
    views.archive.hidden = name !== "archive";
    views.about.hidden = name !== "about";
    footer.hidden = false;
    if (name === "archive") {
      document.querySelector("#globe-mode").hidden = true;
      document.querySelector("#grid-mode").hidden = false;
      document.querySelector("#paths-mode").hidden = true;
      document.querySelectorAll(".mode-nav [data-mode]").forEach(button => {
        button.setAttribute("aria-pressed", String(button.dataset.mode === "grid"));
      });
      void loadNotes();
    }
    if (updateHash) history.replaceState({ viewId: `${name}-view` }, "", `#${name}`);
    window.scrollTo(0, 0);
  }

  document.addEventListener("click", event => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    if (target.closest(".collection-trigger, #return-collection")) {
      event.preventDefault();
      if (dialog.open) dialog.close();
      showView("archive");
    } else if (target.closest(".home-trigger")) {
      event.preventDefault();
      const consent = document.querySelector("#consent-view");
      if (consent) {
        Object.values(views).forEach(view => { view.hidden = true; });
        consent.hidden = false;
      } else showView("home");
    } else if (target.closest(".about-trigger")) {
      event.preventDefault();
      showView("about");
    } else if (target.closest(".share-trigger")) {
      if (!dialog.open) dialog.showModal();
    } else {
      const modeButton = target.closest(".mode-nav [data-mode]");
      if (modeButton) {
        const selectedMode = modeButton.dataset.mode;
        ["globe", "grid", "paths"].forEach(mode => {
          document.querySelector(`#${mode}-mode`).hidden = mode !== selectedMode;
        });
        document.querySelectorAll(".mode-nav [data-mode]").forEach(button => {
          button.setAttribute("aria-pressed", String(button.dataset.mode === selectedMode));
        });
      }
    }
  });

  window.addEventListener("popstate", () => {
    const name = location.hash.slice(1);
    showView(name === "archive" || name === "about" ? name : "home", false);
  });
})();
