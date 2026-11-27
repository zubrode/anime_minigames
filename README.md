# 🎌 Anime Minigames (AniList Edition)

An interactive web application of anime-themed minigames powered by the public **AniList GraphQL API**. Play using global AniList popularity rankings or sync any public AniList username to tailor challenges to your own watched anime and favorite characters.

---

## ✨ Features

* **Higher or Lower — Popularity Edition:** Guess which anime or character holds higher popularity on AniList.
  * **Dual Game Modes:** Switch seamlessly between **Characters** (comparing total favorites) and **Anime** (comparing global popularity/members).
  * **Difficulty Tiers:** Choose between **Easy (Top 50)**, **Normal (Top 200)**, or **Hard (Top 350)** pools.
  * **Streak Tracking:** Tracks both your current score and personal high score during the session.
* **AniList Public Profile Sync:** Enter any public AniList username to filter the game pool using that user's personal anime list instead of the global catalog.
* **Zero-Backend Architecture:** Runs 100% client-side in the browser by querying the AniList GraphQL endpoint directly—no database or API keys required.

---

## 🛠️ Tech Stack

* **Frontend:** React + Vite (JavaScript / JSX)
* **Styling:** Tailwind CSS v4
* **Data Source:** [AniList GraphQL API v2](https://anilist.gitbook.io/anilist-apiv2-docs/)

---

## 🗺️ Roadmap

- [x] **Higher or Lower** (Anime & Character modes + Global/User list filtering)
- [ ] **Shared List Mode:** Enter two AniList usernames to play exclusively with anime both users have in common.
- [ ] **Anime Hangman:** Classic word-guessing game using anime titles or character names with progressive hints.
- [ ] **Guess the Anime from its Synopsis:** Identify the series from a redacted/censored plot summary.
- [ ] **Anime Chain:** Link anime titles or shared voice actors (*seiyuu*) in a continuous chain without repeating entries.
- [ ] **Guess the Anime from its Stats:** Deduce the anime based on release year, studio, genres, episode count, and average score.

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