# 🎌 Anime Minigames (AniList Edition)

An interactive web application of anime-themed minigames powered by the public **AniList GraphQL API**. Play using global AniList popularity rankings or sync any public AniList username to tailor challenges to your own watched anime and favorite characters.

---

## ✨ Features

- **Higher or Lower:** Compare characters or anime and guess which one holds higher popularity or total favorites on AniList.
  - **Dual Game Modes:** Switch seamlessly between **Characters** and **Anime**.
  - **Live Streak Tracking:** Tracks your current streak, personal high score, and saves accumulated progress in real time.
- **AniCard:** Guess the hidden anime within 10 attempts using progressive clues unlocked as you play—including title initials, source material, studio, tags, and cover art. Supports both global catalog and personal user lists.
- **Anime Hangman (*Ahorcado Anime*):** Discover the hidden anime title or character name letter by letter before losing your 5 lives.
- **Seiyuu Connection:** Leverage AniList's Japanese voice cast data to match characters sharing the same *seiyuu* (e.g., *"Which of these 4 characters shares a voice actor with Levi Ackerman?"*).
- **Zoom Out:** Identify a character starting from a heavily zoomed-in or pixelated portrait that gradually clears up with each wrong guess.
- **AniWordle (Loldle-style Comparator):** Guess an anime and compare its attributes against the secret series using color-coded indicators (🟩 exact match for studio, source, or genres; 🟨 partial genre match) and directional arrows (⬆️ / ⬇️ for release year, episode count, or average score).
- **Synopsis Quiz:** Guess the anime from its official plot description with proper nouns censored as `[████]`, using either 4 multiple-choice options or a search bar.
- **60s Time Attack — "Which Anime Is It?":** Fast-paced 60-second blitz where characters appear back-to-back with 4 anime options to build combo multipliers.
- **Anime Chain:** Link anime titles or shared voice actors (*seiyuu*) in a continuous chain without repeating entries.
- **Anime Timeline:** Arrange anime titles or characters in chronological order based on their original release or premiere date.
- **The Impostor:** Spot the odd one out among a group of anime or characters where all but one share a hidden trait, studio, genre, or voice actor.
- **Tag Guess:** Identify the hidden anime from a progressive list of AniList community tags and spoiler-free theme percentages.
- **OP/ED Quiz (AnimeThemes.moe Integration):** Identify the anime from its official opening and ending sequences powered by the **AnimeThemes.moe API**, featuring progressively unblurring video playback, lightweight `.ogg` audio fallback, and pre-bundled static snapshots for instant playback.
- **Who Said It? (Animechan Integration):** Guess which character spoke a famous anime quote—with proper names censored as `[████]` to prevent self-spoilers—across two difficulty modes (**4 Multiple-Choice Options** from distinct series or **Free Search** for double points with an optional anime hint).
- **AniFramed (TMDB Integration):** Framed-style progressive guessing game powered by **TMDB API** episode stills and backdrops, challenging players to identify the anime within 5 increasingly explicit frames.
- **List Detective:** Spot the outlier title a connected AniList user rated `7/10` or lower among three of their `8/10+` favorites, featuring automatic cross-list challenges in 2-player mode.
- **Slot Machine:** Spin a 3-reel slot machine (`Genre` · `Tag` · `Decade`) with guaranteed playable combinations and name as many matching anime as possible within 60 seconds, earning a `+100 pts` full-clear bonus for finding every valid match.
- **AniPuzzle:** Classic sliding tile puzzle (`3×3`, `4×4`, or `5×5`) where players reconstruct scrambled anime cover art with move-par scoring, optional tile numbers, quick peeks, and persistent cumulative score tracking across rounds.
- **AniWho?**: Classic "Guess Who?" deduction board game featuring 4×4 grids of anime or characters (max 2 characters per franchise), Mad-Libs style attribute question builder with custom `localStorage` questions, Solo mode with auto-evaluation and optional auto-flip, and 2-Player Local mode with separate boards, cross-target selection, and manual YES/NO responses.
- **AniConnections**: Connections-style 4×4 character grouping puzzle where players deduce 4 hidden groups of 4 characters from unique franchises using physical traits (`character-traits.json`), AniList metadata (popularity tiers, genres, release year), Japanese seiyuu, and name patterns—featuring procedural non-ambiguous board generation (`src/data/connectionRules.js`), Global, User, and 2-Player Multiplayer pools, 5 lives with "One away" hints, difficulty color banners, and cumulative streak scoring (`20 pts × remaining lives`) with Supabase persistence.
- **Universal Difficulty Tiers (Top 250 / Top 500 / Top 750):** Selectable difficulty pools across catalog-based minigames, letting players scale the challenge from mainstream hits to deeper catalog cuts.
- **Static JSON Snapshots & Instant Global Mode:** Pre-bundled anime, character, theme, quote, and frame pools served via static JSON snapshots for instant, rate-limit-free gameplay without exhausting external API quotas.
- **User Accounts & Leaderboards (Global & Per-Minigame):** Private username/password authentication powered by **Supabase**, featuring persistent player profiles, an overall **Global Cup** ranking, and individual leaderboards for each minigame.
- **Interactive Minigame Previews & Redesigned UI:** Modernized visual interface across the entire hub with interactive minigame previews before starting a match.
- **Refined Gameplay & Search Controls:** Streamlined in-game controls and faster, more responsive anime and character search filtering across guess-based modes.
- **Local Multiplayer & Shared Lists:** Connect up to two public AniList profiles simultaneously to compete locally or filter game pools using both users' shared/combined anime lists.
- **AniList Public Profile Sync:** Connect any public AniList username (with avatar display) to filter game pools using that user's personal anime list instead of the global catalog.
- **Serverless Architecture & Vercel Deployment:** Hosted on **Vercel** for seamless online access across devices, querying APIs directly or via static snapshots and persisting user scores via Supabase without a custom backend server.
- **Character Physical Traits Dataset & Pipeline**: Curated static database (`public/data/character-traits.json`) covering 2,073 unique characters across the Global Top 750 and personal AniList collections with controlled-vocabulary physical attributes, backed by incremental Node.js extraction and schema-validation scripts (`scripts/export-pending-traits.mjs`, `scripts/merge-and-validate-traits.mjs`).
- **Base de datos enriquecida de personajes**: Más de 2.100 personajes clasificados con rasgos físicos, accesorios, **ocupación** y **estilo de combate** para potenciar la profundidad de *AniWho?*, *El Impostor* y *AniConnections*.
- **Sistema de reporte de datos integrado**: Botón y modal reutilizable conectado a Supabase para que los jugadores puedan reportar atributos incorrectos o sugerir correcciones directamente desde las fichas o pantallas de resumen.
---

## 🛠️ Tech Stack

* **Frontend:** React + Vite (JavaScript / JSX)
* **Styling:** Tailwind CSS v4
* **Data Source:** [AniList GraphQL API v2](https://anilist.gitbook.io/anilist-apiv2-docs/)

---

## 🗺️ Roadmap

- [x] **Higher or Lower** (Anime & Character modes + Global/User list filtering)
- [x] **AniCard** (10-attempt anime guessing with progressive clues: initials, source, studio, tags & cover)
- [x] **Anime Hangman** (5-life letter-by-letter guessing for anime titles & characters)
- [x] **Shared List Mode:** Enter two AniList usernames to play exclusively with anime both users have in common.
- [x] **Zoom / Blur Character Guess:** Identify a character starting from a heavily zoomed-in or pixelated portrait that gradually clears up with each wrong guess.
- [x] **Seiyuu Connection (Voice Actor Challenge):** Leverage AniList's Japanese voice cast data to match characters sharing the same *seiyuu* (e.g., *"Which of these 4 characters shares a voice actor with Levi Ackerman?"*).
- [x] **AniWordle (Loldle-style Comparator):** Guess an anime and compare its attributes against the secret series using color-coded indicators (🟩 exact match for studio, source, or genres; 🟨 partial genre match) and directional arrows (⬆️ / ⬇️ for release year, episode count, or average score).
- [x] **Redacted Synopsis Quiz:** Guess the anime from its official plot description with proper nouns censored as `[████]`, using either 4 multiple-choice options or a search bar.
- [x] **60s Time Attack — "Which Anime Is It?":** Fast-paced 60-second blitz where characters appear back-to-back with 4 anime options to build combo multipliers.
- [x] **Anime Chain:** Link anime titles or shared voice actors (*seiyuu*) in a continuous chain without repeating entries.
- [x] **Performance Optimization:** Improve API caching, request batching, and overall page load responsiveness.
- [x] **Expanded Anime Database:** Broaden the available catalog pool beyond top rankings to include deeper seasonal and niche titles.
- [x] **UI/UX Redesign:** Polish visual hierarchy, responsive layouts, animations, and overall page styling.
- [x] **Anime Timeline:** Arrange anime titles or characters in chronological order based on their original release or premiere date.
- [x] **The Impostor:** Spot the odd one out among a group of anime or characters where all but one share a hidden trait, studio, genre, or voice actor.
- [x] **Tag Guess:** Identify the hidden anime from a progressive list of AniList community tags and spoiler-free theme percentages.
- [x] **Static JSON Snapshot for Global Mode:** Pre-bundle top anime, character, theme, quote, and frame pools into static JSON files for instant, rate-limit-free Global mode gameplay.
- [x] **Global Difficulty Tiers (Top 250 / Top 500 / Top 750):** Add selectable pool-depth difficulty levels across all minigames.
- [x] **OP/ED Quiz (AnimeThemes.moe API):** Guess the anime from short audio/video clips of its official openings and endings.
- [x] **Multi-API Integration:** Expand data sources with complementary anime APIs (AniList, AnimeThemes.moe, Animechan, TMDB) via static JSON snapshots for richer game modes and rate-limit resilience.
- [x] **Who Said It? (Animechan API):** Identify the character behind iconic quotes with censored proper nouns (`[████]`), offering both 4 multiple-choice options and a double-points free search mode.
- [x] **AniFramed (TMDB API):** Framed-style progressive guessing game using official episode stills and backdrops, challenging players to identify the anime within 5 increasingly explicit frames.
- [x] **List Detective:** Spot the outlier title a connected AniList user rated `7/10` or lower among three of their `8/10+` favorites, featuring cross-list challenges in 2-player mode.
- [x] **Slot Machine:** Spin a 3-reel combination (`Genre` · `Tag` · `Decade`) and name as many matching anime as possible before time runs out, with a full-clear bonus.
- [x] **AniPuzzle:** Classic sliding tile puzzle (`3×3`, `4×4`, `5×5`) to reconstruct scrambled anime cover art with move-par scoring and cumulative session points.
- [x] **AniWho?:** Classic "Guess Who?" deduction board where players filter 16 characters or anime by AniList attributes to isolate the secret target.
- [x] **AniConnections:** 4x4 grid challenge where players group 16 characters into 4 hidden categories based on shared traits, roles, or franchises.
- [ ] **AniTier:** Interactive drag-and-drop tier list builder using titles from your personal AniList profile or a randomized anime pool.
- [ ] **Six Degrees of Anime:** Connect two seemingly unrelated anime in the fewest possible hops using shared studios, voice actors, or franchise relations.
- [ ] **Anime Draft:** Draft a 5-anime roster across 5 randomized rounds and battle against the CPU or a local opponent across AniList stat categories.
- [ ] **Character Silhouette:** Identify a character from a solid black silhouette that gradually reveals color and detail with each failed attempt.
- [ ] **Color Palette Guess:** Deduce the hidden anime from the 5 dominant colors extracted from its official cover art alongside minimal metadata clues.
- [ ] **Cast Reveal:** Identify the mystery anime as its supporting cast and voice actors are revealed one by one before reaching the main protagonists.
- [ ] **AniGrid:** 3x3 Immaculate Grid-style matrix challenge where players fill each cell with a unique anime matching both row and column criteria.
- [ ] **Profile Customization & Settings:** Dedicated user profile view to manage default AniList handles, avatars, and account preferences, alongside lifetime player statistics.
- [ ] **Achievements & Milestone Badges:** Unlockable achievement system rewarding streaks, accuracy milestones, and mastery across individual minigames.
- [ ] **Record Trophies & Personal Best Badges:** Visual trophy showcase and hub card badges highlighting personal high scores, podium finishes, and broken records.
- [ ] **AniWordle (Characters Mode)**: Classic Wordle-style deduction mode for anime characters powered by the 2,073-character physical traits dataset (`character-traits.json`), comparing attributes per guess (gender, hair color, eye color, height category, age group, species, debut year, and franchise) with color-coded feedback clues.
---

## 🚀 Getting Started

1. **Clone the repository:**
   ```bash
   git clone https://github.com/zubrode/anime_minigames.git
   cd anime_minigames
   ```
2. Install dependencies:
    ```bash
    npm install
    ```
3. Start the local development server:
    ```bash
    npm run dev
    ```
4. Open the local URL shown in the terminal (usually http://localhost:5173/) in your browser.