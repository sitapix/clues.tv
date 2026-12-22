# Phone-as-controller engineering: Jackbox, comparable products, and what it means for a Node / Socket.IO / React game

Researched 22 December 2026. Evidence labels: **[Official]** = published by the company or platform owner; **[RE]** = reverse-engineered or read from third-party code; **[Secondary]** = blog, forum, search summary or community project; **[Repo]** = read directly from JParty source on this branch. "Inferences" are the researcher's own.

Caveat on [RE] web-client findings: they come from a third-party mirror of the jackbox.tv bundle that its owner says is patched for a private server (FRbox). The protocol code looks like Jackbox's own, but no line was compared with the live site.

## 1. What is publicly documented about Jackbox's architecture?

### Takeaway
Jackbox has published almost nothing about its protocol. Official job posts confirm a server relay between browser controllers and the game; community servers and client code fill in the rest: a room service (Blobcast, later Ecast) holding small keyed values with per-client permissions, which phones render.

### Cited Findings
**Official**
- A 10 August 2019 DevOps post names "Blobcast" as "our main server application". It says communication between the web controller and the console game "passes through server infrastructure that we develop and operate", on AWS with an on-call rotation. — [IGDA Chicago job post](https://www.igdachicago.com/listings/jackbox-job1)
- A front-end job post (listing says "4 years ago", so about 2022) gives the stack as Vue 2/3, Vite, Webpack and Marionette on the client; Go 1.17+, Redis and PostgreSQL on the backend; AWS EC2, ELB and NGINX. — [gamejobs.co](https://gamejobs.co/Principal-Front-End-Engineer-at-Jackbox-Games)
- Audience: once player seats are full, up to 10,000 audience members can join and affect the outcome. — [Jackbox, Aug 2022](https://www.jackboxgames.com/blog/the-ability-to-kick-players-and-other-new-features-coming-to-party-pack-9)
- Moderation: a moderator at mod.jackbox.tv can screen player content before it appears on screen. — [Jackbox, Aug 2022](https://www.jackboxgames.com/blog/the-ability-to-kick-players-and-other-new-features-coming-to-party-pack-9)
- Three separate filters: Family-Friendly (removes suggestive *game* content, not player content), Profanity (None/Moderate/Strict, blocks player input), and U.S.-Centric (removes trivia that may not travel). — [Jackbox, Aug 2022](https://www.jackboxgames.com/blog/the-ability-to-kick-players-and-other-new-features-coming-to-party-pack-9)
- Kicking: unrestricted in the lobby; mid-game only while above the minimum player count. Kicked players stay visible in the game but cannot rejoin that room. — [Jackbox, Aug 2022](https://www.jackboxgames.com/blog/the-ability-to-kick-players-and-other-new-features-coming-to-party-pack-9)
- Uninvited guests: room passwords, a "Require Twitch" login, and hiding the four-letter room code. — [Jackbox, Aug 2020](https://www.jackboxgames.com/blog/how-to-keep-your-stream-safe-while-playing-jackbox-games)

**Reverse-engineered: Blobcast (older)**
- A capture from May 2020 shows JSON over an old Socket.IO framing. The phone sends `JoinRoom` with `roomId`, `name`, `joinType: "player"` and a persistent `userId`. The server replies, then pushes `RoomBlobChanged` (shared) and `CustomerBlobChanged` (private to that player). — [annotated capture](https://github.com/Individual-1/jackbox-client/blob/master/samples/messages_annotated.json)
- The private blob is a screen description, for example `state: "Lobby"`, `playerName`, `isAllowedToStartGame`, `playerColors`. — [annotated capture](https://github.com/Individual-1/jackbox-client/blob/master/samples/messages_annotated.json)

**Reverse-engineered: Ecast (newer)**
- A Rust server compatible with Party Packs 2-10 exposes `POST /api/v2/rooms`, `/api/v2/rooms/{code}/play` and a separate `/api/v2/audience/{code}/play`, using WebSocket subprotocol `ecast-v0`. It also still serves Blobcast endpoints. — [jonahbox source](https://github.com/e965/jonahbox/tree/HEAD/src) ; tested games: [README](https://github.com/e965/jonahbox)
- State is a set of typed keyed entities (text, number, object, doodle, text-map) with create/set/update/get operations. Client messages carry `seq`; server messages carry a counter `pc`, and `re` for replies. — [ecast/ws.rs](https://github.com/e965/jonahbox/blob/HEAD/src/ecast/ws.rs)
- Each entity has an access list giving read, write and priority rights to a principal or to everyone (`*`). — [acl.rs](https://github.com/e965/jonahbox/blob/HEAD/src/acl.rs)
- Audience input is aggregated: counters, vote "count groups" and a text ring, rather than per-person state. — [ecast/ws.rs](https://github.com/e965/jonahbox/blob/HEAD/src/ecast/ws.rs)
- Room lookup returns `appTag`, `host`, `audienceHost`, `audienceEnabled`, `locked`, `full`, `minPlayers`, `maxPlayers`, `moderationEnabled`, `passwordRequired`, `twitchLocked`, `locale`, `keepalive` and `controllerBranch`. — [mirrored web client](https://github.com/DdejjCAT/FRbox-site/blob/HEAD/BRQY40Mb.js)

### Inferences
- A separate audience route, separate `audienceHost` and aggregate counters suggest audience load is isolated from the 8-10 real players.
- `appTag` plus `controllerBranch` suggests jackbox.tv is a loader that fetches the right per-game controller after the code is entered. The mirror's per-game bundle folders fit this.
- The room lookup lets the join screen say "full", "locked" or "wrong code" before opening a socket.

### Gaps
- No official protocol documentation, engineering blog or architecture talk was found. The AWS case study is about cloud streaming, not controllers.
- No reliable source on room-code generation, reuse or expiry.
- No official figures for concurrent load. Profanity filter implementation is undocumented.

## 2. Where does authoritative state live, and how do phones render it?

### Takeaway
In Jackbox the TV game appears to own the rules and the server mostly stores and relays. JParty runs the rules on the Node server, which is the better choice for a browser game because the TV tab can be refreshed. Both share the important idea: phones render state they are sent and own none of it.

### Cited Findings
- The host connects with a distinct role and `host-token`; players get a `secret`; moderators need a password. Hosts can also request `replay-since` and `sync-entities`. — [mirrored web client](https://github.com/DdejjCAT/FRbox-site/blob/HEAD/BRQY40Mb.js)
- On connect the server sends `client/welcome` containing the client's id, secret, a `reconnect` flag, and all entities it may see: a full snapshot. — [ecast/ws.rs](https://github.com/e965/jonahbox/blob/HEAD/src/ecast/ws.rs)
- AirConsole uses the same model: the screen is always device 0, and each device publishes a custom state that others observe. — [AirConsole API](https://airconsole.github.io/airconsole-api/)
- Socket.IO preserves message order but delivers at most once by default; events sent to a disconnected client are not kept. — [Socket.IO delivery guarantees](https://socket.io/docs/v4/delivery-guarantees)
- [Repo] JParty keeps every session in server memory and sends a full state set on join (`server/session/session-utils.ts`, `joinSession`). It filters hidden responses and rounds through `server/session/public-state.ts`.

### Inferences
- At-most-once delivery makes "send a full snapshot, then changes" safer than "send events and hope". JParty already does this.
- Practical rule: phone screen = function of (session state, my player state). Anything the player must not know should never leave the server.
- [Repo] In-memory sessions mean a deploy or crash ends every game. The shutdown handler cancels games on purpose. Persisting a snapshot per session would fix this, but matters only if restarts happen during play.

### Gaps
- Which decisions Jackbox games make on the host versus the server cannot be confirmed from public sources.

## 3. Reconnects, phone locking, refreshes, duplicate tabs, late joins, host loss

### Takeaway
Give each phone a persistent identity, keep the seat when the socket drops, resend everything on return, and pause when the host vanishes. JParty covers most of this. Its main gaps are dead-but-"connected" sockets after a phone wakes, no wake lock, and no pause when the TV disconnects.

### Cited Findings
**Jackbox**
- Host loss: since Party Pack 9 the game "will essentially pause for five minutes", keeping game data and players. — [Jackbox, Oct 2022](https://www.jackboxgames.com/how-to-play-party-pack-nine-remotely/)
- Client loss: the client reconnects on abnormal closure (code 1006), starting from a random delay under 500 ms, doubling, and giving up after about 30 s. It emits "waiting", "connecting" and "connected" statuses. It rejoins using stored `id` + `secret`. — [mirrored web client](https://github.com/DdejjCAT/FRbox-site/blob/HEAD/BRQY40Mb.js)
- The client requests a screen wake lock and asks again on return to visibility. — [mirrored web client](https://github.com/DdejjCAT/FRbox-site/blob/HEAD/BRQY40Mb.js)
- Official help says one user per browser per device, with cookies and WebSockets enabled (via search summary; direct fetch returned 403). — [Jackbox support](https://support.jackboxgames.com/hc/en-us/articles/15794785923223-I-m-having-trouble-connecting-my-device-to-the-game)
- An older official FAQ said to refresh and press play after a drop, and that only some early games allowed mid-game joins (via search summary, undated, likely stale; fetch returned 403). — [Jackbox FAQ](https://jackboxgames.zendesk.com/hc/en-us/community/posts/206197183-Jackbox-tv-The-Jackbox-Party-Pack-Help-FAQ?page=5)

**Mobile browser behaviour**
- Developers consistently report that iOS Safari kills sockets on lock or app switch, and that a socket may still claim to be open afterwards. One fix sends an app-level ping and treats 5 s of silence as dead. [Secondary; one project's threshold] — [ezbeq PR](https://github.com/3ll3d00d/ezbeq/pull/169), [unbrewed PR](https://github.com/JollyGrin/unbrewed-p2p/pull/865), [OpenHands PR](https://github.com/OpenHands/OpenHands/pull/17982)

**Socket.IO**
- A client treats the connection as closed after no ping for `pingInterval + pingTimeout`. — [How it works](https://socket.io/docs/v4/how-it-works/)
- Connection state recovery restores id, rooms, data and missed events, but "will not always be successful", so a full resync is still required. — [Connection state recovery](https://socket.io/docs/v4/connection-state-recovery)
- Events emitted while disconnected are buffered and sent on reconnect; `volatile` events are dropped instead. — [Offline behaviour](https://socket.io/docs/v4/client-offline-behavior/)

**Comparable products**
- AirConsole keeps the same device id across disconnect and reconnect in a session. — [AirConsole API](https://airconsole.github.io/airconsole-api/)
- BuzzRoom keeps score and any existing buzz on reconnect, and pauses if the host drops. — [BuzzRoom](https://github.com/mahadi-ibne-bakar/buzzroom)
- BuzzBowl holds a dropped host's or reader's seat for 3 minutes. — [BuzzBowl](https://github.com/justtkeno/BuzzBowl)

**JParty today [Repo]**
- Identity is a random `clientID` in localStorage. Refresh, new socket and late join are handled; late joiners during a buzz window may buzz (`server/session/session.ts`, `connectPlayer`, `attemptReconnectPlayer`).
- The newest connection wins. Turn ownership moves on if the clue picker drops.
- Resync happens on every connect and when the tab becomes visible, but only `if socket.connected` (`client/src/components/common/Layout.tsx`).
- Heartbeat is 10 s + 10 s, so a silent dead socket can take up to about 20 s to be noticed (`server/controller.ts`).
- Sessions expire after 10 minutes only when nobody is connected.
- `disconnectHost` is called on host loss; no pause logic was seen in the disconnect handler. No wake lock exists in `client/src`.

### Inferences
Recommended for JParty, in priority order:
1. **Test the socket on wake.** On `visibilitychange` to visible and on `pageshow`, send an acknowledged ping with a 1-2 s timeout; if it fails, force disconnect and connect. The current check trusts `socket.connected`, which is what a dead socket gets wrong.
2. **Hold a wake lock** on phones and the TV during a game (section 5).
3. **Pause when the last host screen disconnects**, show "TV disconnected, waiting" on phones, and resume from the same state. Otherwise timers run with nobody able to see the clue.
4. **Send buzzes as volatile**, or skip when disconnected. In the installed socket.io-client, `onconnect` flushes buffered events *before* firing `connect`, so a buffered buzz arrives under an unrecognised socket id and is ignored while the phone shows "Buzzed!".
5. **Confirm the buzz.** Show "Buzzed!" on tap, but revert if the server does not acknowledge quickly.
6. **Duplicate tabs:** when a newer tab takes over, tell the old socket "you're playing in another tab" and stop it re-claiming. Today the older tab can take the seat back when it is viewed again.

### Gaps
- No current WebKit documentation states exactly when iOS suspends sockets; test on real devices.
- The host-pause gap was judged from the disconnect path only, not by running a game.

## 4. Making the buzzer race fair

### Takeaway
Arrival order at the server measures network speed as well as reflexes. The usual fix is: synchronise clocks, open the buzzer at one scheduled instant, have phones report their tap time, wait a short window, then rank by capped corrected time. JParty does the first two and then picks a weighted-random winner, so the fastest player does not necessarily win.

### Cited Findings
**Real Jeopardy!**
- Buzzers are enabled by a staff member when the host finishes reading, lights signal it, and an early buzz locks that player out for a quarter of a second. [Secondary] — [Mental Floss](https://www.mentalfloss.com/article/504444/why-those-jeopardy-buzzers-are-even-more-anxiety-producing-they-look)

**How online buzzers handle it**
- Starcraft Jeopardy (2015): each phone times the gap between receiving "buzzer active" and the tap, sends only the gap, and the server waits 500 ms and picks the smallest. The window must exceed one-way latency. It openly trusts clients not to cheat. — [Troy Pavlek](https://troypavlek.ca/posts/building-starcraft-jeopardy-online-buzzer)
- BuzzRoom: NTP-style sync every 2 s during a round, ranking by latency-corrected time, client times clamped by the server, and buzzes within 50 ms flagged as near-ties. — [BuzzRoom](https://github.com/mahadi-ibne-bakar/buzzroom)
- Buzzy: accepts client timestamps but caps the correction at RTT/2 + 50 ms (via search summary). — [Buzzy PR](https://github.com/Mini-pen/buzzy-live-games/pull/22)
- BuzzBowl: waits 120 ms after the first buzz, then ranks by how many words each player had seen, trusting that only within 1.2 s. — [BuzzBowl](https://github.com/justtkeno/BuzzBowl)
- BuzzIn.live, a commercial buzzer, advertises latency correction and an early-buzz penalty without explaining either. — [BuzzIn.live](https://buzzin.live/)

**Clock sync and lag compensation**
- Cristian's algorithm sets the client clock to server time + RTT/2, and improves by choosing good samples from many. — [Wikipedia](https://en.wikipedia.org/wiki/Cristian%27s_algorithm)
- Action games use the same idea: the client sends the time of the shot and the server judges what the player saw then. — [Gambetta](https://gabrielgambetta.com/lag-compensation.html)
- Rewind should be limited; Unity suggests 250-500 ms of history (via search summary). — [Unity](https://docs.unity3d.com/Packages/com.unity.netcode@1.8/manual/server-rewind.html)

**Device, TV and audio delay**
- Browser reaction times are over-reported by the device itself: about 58 ms on an iPhone 6S and 66-70 ms on a Galaxy S7, with ranges of roughly 45-131 ms (hardware from 2015-16). — [PMC7280355](https://pmc.ncbi.nlm.nih.gov/articles/PMC7280355)
- TV delay depends on picture mode. One budget TV went from 89 ms to 14 ms with game mode on; motion interpolation gave nearly 129 ms on one TCL. [Secondary, via search summaries; RTINGS' own table was not readable] — [voltreflex](https://voltreflex.com/blog/tv-input-lag/), [RTINGS on interpolation](https://www.rtings.com/tv/learn/research/gaming-motion-interpolation-gta-vi)
- Bluetooth audio: commonly quoted 150-300 ms for SBC and 100-250 ms for AAC, over 300 ms on some TVs and soundbars. [Secondary; vendor pages] — [Aurora Sound](https://www.aurorasound.net/news/bluetooth-audio-latency-guide), [Purity](https://www.puritybymonster.com/how-to-fix-bluetooth-audio-delay-and-lip-sync-lag/)
- Screen mirroring: often quoted as 80-200 ms for AirPlay and 300-600 ms for Chromecast. Low-quality, inconsistent sources; use as order of magnitude only. — [1001TVs](https://www.1001tvs.com/how-to-play-mobile-games-on-tv-with-low-latency-2026-guide/)

**JParty today [Repo]**
- Three sync samples per connect, keeping the lowest RTT (`client/src/misc/socket.ts`).
- The server schedules a future opening time, waits for each phone to confirm receipt, then opens at least 500 ms later (`getWindowOpenPadMs`). Buzzes arriving before opening are ignored.
- The first buzz starts a window of 750 ms ÷ clue difficulty (1-5), so 750 ms on the easiest clue and **150 ms on the hardest**. The winner is a weighted random pick: winning halves a player's weight, losing doubles it (`server/session/session.ts`, `getFinalBuzzPlayerID`).
- The random pick is deliberate, to avoid rewarding network speed and to help players catch up (`documentation/overview.md`).
- Tapping early shows "Too soon!" with no penalty. The buzzer listens on `pointerdown`, the right event for speed.

### Inferences
- **Scheduled opening already removes most network unfairness at the start** of the race. What remains is the trip back, which a tap timestamp fixes.
- **Decision for the owner: is a buzz a race or a lottery?** If a race, use:
  1. Phone sends `{windowID, reactionMs}`, where `reactionMs` = tap time minus the synced opening time, measured with `performance.now()`.
  2. Server computes its own estimate: arrival time - opening time - RTT/2, with RTT measured by the server.
  3. Clamp the client value to that estimate ± about 50 ms. Reject anything below about 100 ms as anticipation or tampering.
  4. Collect for a fixed 250-300 ms, or until every eligible phone has buzzed.
  5. Lowest time wins. Within about 30-50 ms, call it a tie and use the existing weighted pick.
  This keeps the catch-up mechanic for real ties only. The numbers are starting points, not sourced constants.
- **If the lottery stays, fix the 150 ms window.** It starts at the first *arrival*, so on hard clues a slower connection can miss it entirely, the very unfairness the design aims to avoid. Use a floor of about 250 ms.
- **The phone must be the "go" signal.** TV and speaker delay is identical for everyone in the room, so it does not favour one player, but it does make the TV cue late against the phones. Remote players on a stream are at a real disadvantage. Never time the race from TV audio.
- Re-sync clocks periodically and on wake, not only on connect; three samples on a waking Wi-Fi radio can be poor.
- Cheating matters little among friends. Clamping is enough; do not build more.
- An early-tap lockout of 250 ms would match the show and discourage mashing. This is a rules choice.

### Gaps
- Protobowl's, QBReader's and Sporcle's actual tie rules are undocumented; clones are not proof.
- No high-quality measurement of casting delay was found.

## 5. Mobile web constraints, checked for December 2026

### Takeaway
iPhones still have no web vibration and no element fullscreen. Wake lock now works everywhere that matters, over HTTPS only. Safari gained the keyboard-resize setting JParty already uses only eight days before this research, so most iPhones will not have it yet.

### Cited Findings
| Capability | iPhone | Android Chrome | Note |
|---|---|---|---|
| Vibration | **No**, every version through 27.3 | Yes | [caniuse](https://caniuse.com/vibration) |
| Haptic via switch control | A real tap only; scripted triggers reported dead since iOS 26.5 [Secondary] | n/a | [dev.to](https://dev.to/wingo-ui/web-vibration-api-haptic-feedback-on-android-and-iphone-32bk) |
| Screen Wake Lock | Yes; home-screen apps fixed in 18.4 | Yes | Baseline since March 2025, HTTPS only: [MDN](https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API), [WebKit](https://webkit.org/blog/16574/webkit-features-in-safari-18-4/) |
| `interactive-widget` | **New in Safari 27.3 (14 Dec 2026)**; default `resizes-visual` | Yes | [WebKit 27.3](https://webkit.org/blog/18661/webkit-features-for-safari-27-3/) |
| Element fullscreen | **No**; bug still open on 30 Oct 2026 | Yes | [WebKit bug 206854](https://bugs.webkit.org/show_bug.cgi?id=206854) |

- Wake lock is released when the page is hidden and may be refused on low battery or power-save, so request it again on return and handle failure. — [MDN](https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API)
- `touch-action: manipulation` disables double-tap zoom and removes the click delay while keeping pinch zoom. — [MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/touch-action)
- iOS audio must be started inside a real gesture; reports say `pointerdown` does not count, and that the context can stick in an "interrupted" state after a call, Siri or backgrounding. [Secondary] — [js2devlog](https://js2devlog.com/en/devlog/ios-safari-audio-unlock), [tc-mobile issue](https://github.com/unfoldingWord/tc-mobile/issues/106)
- `navigator.audioSession.type = "playback"` declares media playback; experimental, not Baseline. — [MDN](https://developer.mozilla.org/en-US/docs/Web/API/AudioSession/type). One developer uses it so the silent switch does not mute Web Audio, untested on a real iPhone. — [skat PR](https://github.com/j4nric/skat-roguelite/pull/73)

**JParty today [Repo]**
- Already has `viewport-fit=cover`, `interactive-widget=resizes-content`, `100dvh`, `overscroll-behavior: none`, `touch-action: manipulation` and `pointerdown` buzzing.
- Calls `navigator.vibrate?.()` for buzzes and prompts: silent no-ops on every iPhone.
- Offers a LAN address for phones (`/api/lan-address`).

### Inferences
- **Never rely on vibration to say "your turn".** Pair it with a full-screen colour change, and a sound if players opt in.
- **Keep a `visualViewport` fallback** for typed answers until Safari 27.3 is widespread, and test the wager and answer screens on an older iPhone.
- **Wake lock will fail over `http://192.168...`** because it needs HTTPS. LAN players need a "turn off auto-lock" hint or an HTTPS address.
- Fullscreen on iPhone is only available through Add to Home Screen, which is not worth asking of party guests. Design for visible browser bars.
- Keep game audio on the TV; unlock it from the host's first click.

### Gaps
- No primary source confirms the iOS 26.5 haptic change or the silent-switch behaviour.

## 6. How Kahoot, AirConsole and others approach it

### Takeaway
Everyone converges on code-based joining, a big shared screen and thin phone controllers. They differ on speed: Kahoot scores each person's response time, so there is no single race to lose; AirConsole gives developers a synchronised clock and leaves fairness to them.

### Cited Findings
- **Kahoot:** points fall with response time: roughly max × (1 - (response time ÷ timer) ÷ 2). Answering 2 s into a 30 s question gives about 967 of 1,000. (Via search summary; direct fetch returned 403.) — [Kahoot help](https://support.kahoot.com/hc/en-us/articles/115002303908-How-points-work)
- **Kahoot protocol [RE]:** a testing project describes a Bayeux-style handshake, subscription and heartbeat, with time sync used to schedule answers. Unverified. — [kahoot-lab](https://github.com/goodgamescontact12345-wq/kahoot-lab)
- **AirConsole:** `getServerTime()` gives a synchronised clock when `synchronize_time` is on; devices expose a `slow_connection` flag; `setActivePlayers()` fixes player numbers for a round. — [AirConsole API](https://airconsole.github.io/airconsole-api/)
- **AirConsole vibration:** on iOS without its app, requested durations are ignored and a preset is used. — [AirConsole API](https://airconsole.github.io/airconsole-api/)

### Inferences
- With Kahoot's formula, 100 ms of extra delay on a 30 s question costs under 2 points in 1,000. In a winner-takes-all buzz it can decide the clue. That is why JParty needs the extra care and Kahoot does not.
- Borrow AirConsole's `slow_connection` idea: show a small "weak connection" badge on a phone whose RTT is high, so a lost race feels explained.

### Gaps
- No official Kahoot engineering material on latency or rejoining was found.
