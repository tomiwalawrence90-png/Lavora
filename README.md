# LAVORA 4.0

Same stack as 2.0 (static PWA + Supabase). Same tables: `profiles`, `posts`, `messages`. No migration needed.

## Optional: enable photo / video posts
The composer uploads media to a Supabase Storage bucket named `post-media`. Until it exists, posts fall back to text-only.
1. Supabase → Storage → New bucket → name `post-media` → **Public**.
2. Run in the SQL editor:
```sql
create policy "users upload own media" on storage.objects for insert to authenticated
with check (bucket_id = 'post-media' and (storage.foldername(name))[1] = auth.uid()::text);
```

## Optional: show real names in feed/chat
Feed and chat show each person's display name/avatar if `profiles` is readable by logged-in users:
```sql
create policy "profiles readable by members" on profiles for select to authenticated using (true);
```
Otherwise they show "LAVORA Member" (as in 2.0).

## Deploying an update
Service-worker cache is now `lavora-v6`, so users get the new version automatically on next load.

## Profile photos
Profile photos are cropped square and uploaded to the same `post-media` bucket (folder = your user id). If the bucket isn't set up, a small embedded copy is saved in `profiles.avatar_url` instead, so photos work with no setup.

## Notes
- The "follow" icon on posts is saved on the device only until a `follows` table exists.

## What's new in 4.0
- **Sidebar menu** (hamburger, swipe-to-close; permanent on desktop): Home, Explore Games, Live Arena, Go Live Studio, Public Chat, Saved posts, Notifications, Search, Profile, Settings, Log out.
- **Home is now just the feed** (composer + posts with Everyone / Following / My posts filters).
- **Bottom bar**: Home, Games, Live, Chat, Profile.
- **New pages**: Games (moved from Home, includes My Games), Saved posts, Settings.
- **Post actions**: like, comment, save, share.
- **Works without a backend**: if Supabase is unreachable (or its script can't load) the app switches to on-device accounts, posts, chat, profiles and media. Likes, saves, comments, follows and notifications are always on-device.
- Browser back/forward and deep links (`#games`, `#settings`...), notification badge, loading skeletons, retry on feed errors, offline/online toasts, reduce-motion and autoplay settings.

## Game images
Each game uses `images/<slug>.jpg` (600×800 card art) and `images/<slug>-banner.jpg` (1600×600). Add a game by adding one `G("slug", "Name", "Category", "Platforms", "XX")` line in `script.js`.
Blood Strike and Mobile Legends have no photos, so they use their SVG art. A missing image falls back to the SVG, then to the gradient + monogram.
Used in: game grid, Featured banner carousel, game detail sheet, search results, My Games chips, profile banner (your first favourite game with a banner) and the Live Studio preview.

## Fonts
Outfit (UI) and Orbitron (LAVORA wordmark) load from Google Fonts; system fonts are the offline fallback. Change them in `index.html` and the `--font` / `--display` variables in `style.css`.

## 5.0 changes
- Light theme by default; dark mode toggle in the sidebar (saved on device).
- Post detail pages (`#post/<id>`) with comments, other users' profiles (`#user/<id>`).
- Sign-up onboarding: avatar + profile design, then favourite games. Shown to any account without a username.
- New logo and app icons. Service-worker cache is now `lavora-v9`.
- Viewing other people's profiles needs the `profiles readable by members` policy above.

## 6.0 changes

### Chat
- **Emoji picker** (Recent, Smileys, Gestures, Hearts, Gaming, Fun) and **stickers**: built-in *Gamer* text stickers, big-emoji stickers, and **My stickers**.
- **Custom stickers**: tap **Add** to turn any image (PNG/JPG/WebP/SVG, small GIFs stay animated) into a sticker. **Import pack / Export** share a `.json` pack between devices. In chat, use ⋯ → *Add to my stickers* / *Save as sticker* to steal one you like. Stickers are stored on the device (max 48) and uploaded to the `post-media` bucket when sent (falls back to embedding if the bucket isn't set up).
- **Send photos**: image button (or paste an image) → preview → optional caption → send. Tap a photo to open it full screen.
- **Edit and delete your own messages**: ⋯ on your message. Edited messages show an "edited" label. Changes appear live for everyone.
  **Run `supabase-chat-policies.sql` once** in the Supabase SQL editor, otherwise Supabase blocks edits/deletes.
- No new tables or columns. Photos/stickers/edited flags are encoded inside the existing `messages.content`.

### Login streak
- Opening LAVORA on a new day checks you in: a celebration sheet shows your flame, counter, the last 7 days, progress to the next reward and confetti on milestones (3, 7, 14, 30, 60, 100, 200, 365 …).
- Flame evolves by tier: Spark → Flame → Blaze → Inferno → Mythic (30+) → Legend (100+).
- Streak chip in the header, streak card on your profile. Missing a full day resets to 1 (your best is kept).
- Stored on the device per account (like follows/likes). Respects the "reduce motion" setting.
- Service-worker cache is now `lavora-v11`.

## 7.0 changes — real live streaming (Agora)
- Live Studio now publishes camera + mic through Agora. LIVE only shows after Agora and the server both confirm.
- Live Arena lists real streams; tap one to watch (audience role, no publish rights).
- Tokens are issued by the Supabase Edge Function `supabase/functions/agora-token` — the App Certificate never touches the app.
- Free-tier protection: server-side usage estimate, safety buffer, master switch `live_config.streaming_enabled` (OFF by default), fails closed.
- Setup: run `supabase/migrations/20261123_live_streams.sql`, set secrets, deploy the function, then enable streaming.
- Not included yet: per-stream chat, gifts, Android gameplay capture (native Capacitor milestone).
- Service-worker cache is now `lavora-v12`.

## 7.1 changes — live redesign, screen share, chat
- New Live Studio layout: Camera or Screen + face modes (face cam in a corner you choose), live state chip, viewer/heart counters, host chat panel.
- Screen sharing is desktop-browser only (Chrome/Edge). Phones cannot share their screen from a browser.
- Viewer redesign: full-screen player, streamer chip, live chat overlay, spammable heart button (tap or hold), emoji, stickers.
- Gifts are design-only: sent like stickers, shown as banners and pop-ups, no coins charged.
- Chat lives in `stream_chat` (RLS, 1 message / 700 ms per user). Hearts are ephemeral Realtime broadcasts.
- Run `supabase/migrations/20261124_live_chat.sql` and redeploy the `agora-token` function (gameplay streams are now accepted and metered at a higher rate).
- Service-worker cache is now `lavora-v13`.

## 7.2 changes — Android app
- `android-app/` is a Capacitor wrapper of the live site plus a native plugin: phone screen + front-camera picture-in-picture, microphone, foreground service, native heartbeat. See `android-app/README-ANDROID.md`.


## 8.0 changes — Private Chat (one-to-one)
- Added a separate **Private Messages** page. Public Chat remains unchanged and available from the existing Chat navigation.
- Members can search LAVORA profiles by username or display name and start a private one-to-one conversation with any member.
- Conversations and messages are stored in separate `private_conversations` and `private_messages` tables; they do not use the public `messages` room.
- Row Level Security restricts conversation/message reads to the two members and message sending to the signed-in sender.
- Incoming messages use Supabase Realtime.

### Required Supabase setup
1. Back up the current project and database before deployment.
2. In Supabase Dashboard → SQL Editor, open `supabase/migrations/20261130_private_chat.sql`, copy its SQL contents into the editor, then run them. Do not paste the file path itself as SQL.
3. In Supabase → Database → Replication, confirm `private_messages` is enabled for Realtime if your project does not automatically include the publication change from the migration.
4. Ensure signed-in members can read profiles. If this policy is not already present, run:
   ```sql
   create policy "profiles readable by members" on public.profiles
   for select to authenticated using (true);
   ```
5. Deploy the complete project files. Keep the existing Supabase URL/key, Agora function/secrets, and all existing environment settings unchanged.

### Important behavior
- Private Chat requires an authenticated Supabase account and an internet connection. It intentionally does not pretend to deliver private messages in LAVORA's local/offline demo mode.
- This feature currently supports text messages only. Public Chat's existing emoji/sticker/photo tools are unchanged.
- The app source has been updated, but the migration still must be run in the actual Supabase project before the feature can work for users.

## Communities and expanded game catalogue
- The Communities page includes official game hubs and member-created communities with join/leave and text discussions.
- Run `supabase/migrations/20261201_communities.sql` by copying the file contents into Supabase SQL Editor. It seeds official hubs for popular games and creates the membership, post, vote, and comment tables with row-level security.
- New community features require a signed-in online Supabase account.

## Shared likes & comments, live updates, and the "+" button
- **Home-feed likes and comments are now shared.** Before, they were saved only in each phone's browser, so a second phone could never see them. They now live in `post_likes` and `post_comments` and update on every device within a moment (Supabase Realtime), with a 20-second catch-up check and an instant refresh when the phone wakes up or reconnects.
- **Run `supabase/migrations/20261202_engagement_realtime.sql` once** (copy the contents into the SQL Editor). It also turns on Realtime for community votes, comments and new posts. Until it is run, likes and comments keep working on-device only and the app shows a one-time hint.
- Likes and comments on old real posts that were only saved on a device are replaced by the shared ones. Demo posts and device-only posts still work on-device.
- Community pages now update votes and comment counts in place, and show a "New posts · tap to load" pill when someone else posts.
- **Bottom bar:** Groups was replaced by a centre **+** (new post / new community). Communities is in the sidebar menu.
- Service-worker cache is now `lavora-v18`.

## Video player
- Videos in posts (feed, post page and the composer preview) use a custom player: `player.js` + `player.css`. If `player.js` fails to load, the browser's own controls are used instead.
- Touch: tap to show controls or resume, double-tap the left/right side to skip 10 s, drag the bar to scrub. Mouse: click = play/pause, double-click = fullscreen, hover the bar for a time preview, hover the speaker for volume. Keyboard (click the video first): Space/K, arrows, M, F.
- Also: speed button (1×, 1.25×, 1.5×, 2×, 0.5×), buffered/loading indicator, replay at the end, only one video plays at a time, and your mute/volume choice is remembered.
- Service-worker cache is now `lavora-v19`.
