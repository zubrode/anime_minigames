# 🎌 Anime Minigames (AniList Edition)

An interactive web application of anime-themed minigames powered by the public **AniList GraphQL API**. Play using global AniList popularity rankings or sync any public AniList username to tailor challenges to your own watched anime and favorite characters.

---

## ✨ Features

- **Higher or Lower:** Compare characters or anime and guess which one holds higher popularity or total favorites on AniList.
  - **Dual Game Modes:** Switch seamlessly between **Characters** and **Anime**.
  - **Difficulty Tiers:** Choose between **Easy (Top 50)**, **Normal (Top 200)**, or **Hard (Top 350)** pools.
  - **Streak Tracking:** Tracks both your current score and personal high score during the session.
- **AniCard:** Guess the hidden anime within 10 attempts using progressive clues unlocked as you play—including title initials, source material, studio, tags, and cover art. Supports both global catalog and personal user lists.
- **Anime Hangman (*Ahorcado Anime*):** Discover the hidden anime title or character name letter by letter before losing your 5 lives.
- **Seiyuu Connection:** Leverage AniList's Japanese voice cast data to match characters sharing the same *seiyuu* (e.g., *"Which of these 4 characters shares a voice actor with Levi Ackerman?"*).
- **Zoom Out:** Identify a character starting from a heavily zoomed-in or pixelated portrait that gradually clears up with each wrong guess.
- **AniWordle (Loldle-style Comparator):** Guess an anime and compare its attributes against the secret series using color-coded indicators (🟩 exact match for studio, source, or genres; 🟨 partial genre match) and directional arrows (⬆️ / ⬇️ for release year, episode count, or average score).
- **Synopsis Quiz:** Guess the anime from its official plot description with proper nouns censored as `[████]`, using either 4 multiple-choice options or a search bar.
- **60s Time Attack — "Which Anime Is It?":** Fast-paced 60-second blitz where characters appear back-to-back with 4 anime options to build combo multipliers.
- **Anime Chain:** Link anime titles or shared voice actors (*seiyuu*) in a continuous chain without repeating entries.
- **Local Multiplayer & Shared Lists:** Connect up to two public AniList profiles simultaneously to compete locally or filter game pools using both users' shared/combined anime lists.
- **AniList Public Profile Sync:** Connect any public AniList username (with avatar display) to filter game pools using that user's personal anime list instead of the global catalog.
- **Zero-Backend Architecture:** Runs 100% client-side in the browser by querying the AniList GraphQL endpoint directly—no database or API keys required.

---

## 🛠️ Tech Stack

* **Frontend:** React + Vite (JavaScript / JSX)
* **Styling:** Tailwind CSS v4
* **Data Source:** [AniList GraphQL API v2](https://anilist.gitbook.io/anilist-apiv2-docs/)

---

## 🗺️ Roadmap

- [x] **Higher or Lower** (Anime & Character modes + 3 difficulty tiers + Global/User list filtering)
- [x] **AniCard** (10-attempt anime guessing with progressive clues: initials, source, studio, tags & cover)
- [x] **Anime Hangman** (5-life letter-by-letter guessing for anime titles & characters)
- [x] **Shared List Mode:** Enter two AniList usernames to play exclusively with anime both users have in common.
- [x] **Zoom / Blur Character Guess:** Identify a character starting from a heavily zoomed-in or pixelated portrait that gradually clears up with each wrong guess.
- [x] **Seiyuu Connection (Voice Actor Challenge):** Leverage AniList's Japanese voice cast data to match characters sharing the same *seiyuu* (e.g., *"Which of these 4 characters shares a voice actor with Levi Ackerman?"*).
- [ ] **AniWordle (Loldle-style Comparator):** Guess an anime and compare its attributes against the secret series using color-coded indicators (🟩 exact match for studio, source, or genres; 🟨 partial genre match) and directional arrows (⬆️ / ⬇️ for release year, episode count, or average score).
- [ ] **Redacted Synopsis Quiz:** Guess the anime from its official plot description with proper nouns censored as `[████]`, using either 4 multiple-choice options or a search bar.
- [ ] **60s Time Attack — "Which Anime Is It?":** Fast-paced 60-second blitz where characters appear back-to-back with 4 anime options to build combo multipliers.
- [ ] **Anime Chain:** Link anime titles or shared voice actors (*seiyuu*) in a continuous chain without repeating entries.
- [ ] **Performance Optimization:** Improve API caching, request batching, and overall page load responsiveness.
- [ ] **Expanded Anime Database:** Broaden the available catalog pool beyond top rankings to include deeper seasonal and niche titles.
- [ ] **UI/UX Redesign:** Polish visual hierarchy, responsive layouts, animations, and overall page styling.
- [ ] **AniConnections:** 4x4 grid challenge where players group 16 characters into 4 hidden categories based on shared traits, roles, or franchises.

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