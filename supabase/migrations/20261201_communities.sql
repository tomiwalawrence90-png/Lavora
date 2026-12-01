-- Run the contents of this file in Supabase SQL Editor (not its path).
create table if not exists public.communities (
 id uuid primary key default gen_random_uuid(), slug text not null unique,
 name text not null check (char_length(name) between 3 and 60),
 description text not null default '' check (char_length(description) <= 300),
 game_slug text, is_official boolean not null default false,
 creator_id uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now()
);
create table if not exists public.community_members (
 community_id uuid not null references public.communities(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(), primary key(community_id,user_id)
);
create table if not exists public.community_posts (
 id uuid primary key default gen_random_uuid(),
 community_id uuid not null references public.communities(id) on delete cascade,
 author_id uuid not null references auth.users(id) on delete cascade,
 title text not null check (char_length(title) between 3 and 160),
 content text not null check (char_length(content) between 1 and 5000),
 created_at timestamptz not null default now()
);
create table if not exists public.community_post_votes (
 post_id uuid not null references public.community_posts(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 value smallint not null check (value in (-1,1)),
 created_at timestamptz not null default now(), primary key(post_id,user_id)
);
create table if not exists public.community_comments (
 id uuid primary key default gen_random_uuid(),
 post_id uuid not null references public.community_posts(id) on delete cascade,
 author_id uuid not null references auth.users(id) on delete cascade,
 content text not null check (char_length(content) between 1 and 2000),
 created_at timestamptz not null default now()
);
create index if not exists community_posts_feed_idx on public.community_posts(community_id,created_at desc);
create index if not exists community_comments_post_idx on public.community_comments(post_id,created_at);
alter table public.communities enable row level security;
alter table public.community_members enable row level security;
alter table public.community_posts enable row level security;
alter table public.community_post_votes enable row level security;
alter table public.community_comments enable row level security;
drop policy if exists "Communities are readable" on public.communities;
create policy "Communities are readable" on public.communities for select to authenticated using (true);
drop policy if exists "Members create nonofficial communities" on public.communities;
create policy "Members create nonofficial communities" on public.communities for insert to authenticated with check (auth.uid()=creator_id and not is_official and game_slug is null);
drop policy if exists "Members can join communities" on public.community_members;
create policy "Members can join communities" on public.community_members for insert to authenticated with check (auth.uid()=user_id);
drop policy if exists "Members can leave communities" on public.community_members;
create policy "Members can leave communities" on public.community_members for delete to authenticated using (auth.uid()=user_id);
drop policy if exists "Memberships are readable" on public.community_members;
create policy "Memberships are readable" on public.community_members for select to authenticated using (true);
drop policy if exists "Community posts are readable" on public.community_posts;
create policy "Community posts are readable" on public.community_posts for select to authenticated using (true);
drop policy if exists "Members can post in joined communities" on public.community_posts;
create policy "Members can post in joined communities" on public.community_posts for insert to authenticated with check (auth.uid()=author_id and exists(select 1 from public.community_members m where m.community_id=community_posts.community_id and m.user_id=auth.uid()));
drop policy if exists "Community post votes are readable" on public.community_post_votes;
create policy "Community post votes are readable" on public.community_post_votes for select to authenticated using (true);
drop policy if exists "Members can vote once per post" on public.community_post_votes;
create policy "Members can vote once per post" on public.community_post_votes for insert to authenticated with check (auth.uid()=user_id);
drop policy if exists "Members can change their vote" on public.community_post_votes;
create policy "Members can change their vote" on public.community_post_votes for update to authenticated using (auth.uid()=user_id) with check (auth.uid()=user_id);
drop policy if exists "Members can remove their vote" on public.community_post_votes;
create policy "Members can remove their vote" on public.community_post_votes for delete to authenticated using (auth.uid()=user_id);
drop policy if exists "Community comments are readable" on public.community_comments;
create policy "Community comments are readable" on public.community_comments for select to authenticated using (true);
drop policy if exists "Members can comment in joined communities" on public.community_comments;
create policy "Members can comment in joined communities" on public.community_comments for insert to authenticated with check (auth.uid()=author_id and exists(select 1 from public.community_posts p join public.community_members m on m.community_id=p.community_id where p.id=community_comments.post_id and m.user_id=auth.uid()));
-- Official game hubs mirror the catalogue so every title has its own community.
insert into public.communities(slug,name,description,game_slug,is_official) values
 ('game-ea-sports-fc','EA SPORTS FC','Official LAVORA hub for EA SPORTS FC players.','ea-sports-fc',true),
 ('game-efootball','eFootball','Official LAVORA hub for eFootball players.','efootball',true),
 ('game-fc-mobile','FC Mobile','Official LAVORA hub for FC Mobile players.','fc-mobile',true),
 ('game-rocket-league','Rocket League','Official LAVORA hub for Rocket League players.','rocket-league',true),
 ('game-call-of-duty-mobile','Call of Duty Mobile','Official LAVORA hub for Call of Duty Mobile players.','call-of-duty-mobile',true),
 ('game-valorant','Valorant','Official LAVORA hub for Valorant players.','valorant',true),
 ('game-overwatch-2','Overwatch 2','Official LAVORA hub for Overwatch 2 players.','overwatch-2',true),
 ('game-rainbow-six-siege','Rainbow Six Siege','Official LAVORA hub for Rainbow Six Siege players.','rainbow-six-siege',true),
 ('game-blood-strike','Blood Strike','Official LAVORA hub for Blood Strike players.','blood-strike',true),
 ('game-free-fire','Free Fire','Official LAVORA hub for Free Fire players.','free-fire',true),
 ('game-pubg-mobile','PUBG Mobile','Official LAVORA hub for PUBG Mobile players.','pubg-mobile',true),
 ('game-fortnite','Fortnite','Official LAVORA hub for Fortnite players.','fortnite',true),
 ('game-apex-legends','Apex Legends','Official LAVORA hub for Apex Legends players.','apex-legends',true),
 ('game-mobile-legends','Mobile Legends','Official LAVORA hub for Mobile Legends players.','mobile-legends',true),
 ('game-league-of-legends','League of Legends','Official LAVORA hub for League of Legends players.','league-of-legends',true),
 ('game-dota-2','Dota 2','Official LAVORA hub for Dota 2 players.','dota-2',true),
 ('game-elden-ring','Elden Ring','Official LAVORA hub for Elden Ring players.','elden-ring',true),
 ('game-genshin-impact','Genshin Impact','Official LAVORA hub for Genshin Impact players.','genshin-impact',true),
 ('game-asphalt-legends-unite','Asphalt Legends Unite','Official LAVORA hub for Asphalt Legends Unite players.','asphalt-legends-unite',true),
 ('game-forza-horizon-5','Forza Horizon 5','Official LAVORA hub for Forza Horizon 5 players.','forza-horizon-5',true),
 ('game-minecraft','Minecraft','Official LAVORA hub for Minecraft players.','minecraft',true),
 ('game-roblox','Roblox','Official LAVORA hub for Roblox players.','roblox',true),
 ('game-gta-v','GTA V','Official LAVORA hub for GTA V players.','gta-v',true),
 ('game-stardew-valley','Stardew Valley','Official LAVORA hub for Stardew Valley players.','stardew-valley',true),
 ('game-the-sims-4','The Sims 4','Official LAVORA hub for The Sims 4 players.','the-sims-4',true),
 ('game-tekken-8','Tekken 8','Official LAVORA hub for Tekken 8 players.','tekken-8',true),
 ('game-among-us','Among Us','Official LAVORA hub for Among Us players.','among-us',true),
 ('game-clash-royale','Clash Royale','Official LAVORA hub for Clash Royale players.','clash-royale',true),
 ('game-brawl-stars','Brawl Stars','Official LAVORA hub for Brawl Stars players.','brawl-stars',true),
 ('game-counter-strike-2','Counter-Strike 2','Official LAVORA hub for Counter-Strike 2 players.','counter-strike-2',true),
 ('game-hearthstone','Hearthstone','Official LAVORA hub for Hearthstone players.','hearthstone',true),
 ('game-cyberpunk-2077','Cyberpunk 2077','Official LAVORA hub for Cyberpunk 2077 players.','cyberpunk-2077',true),
 ('game-rocket-league-sideswipe','Rocket League Sideswipe','Official LAVORA hub for Rocket League Sideswipe players.','rocket-league-sideswipe',true),
 ('game-pes-2021','eFootball PES 2021','Official LAVORA hub for eFootball PES 2021 players.','pes-2021',true),
 ('game-dead-by-daylight','Dead by Daylight','Official LAVORA hub for Dead by Daylight players.','dead-by-daylight',true),
 ('game-dying-light-2','Dying Light 2','Official LAVORA hub for Dying Light 2 players.','dying-light-2',true),
 ('game-resident-evil-village','Resident Evil Village','Official LAVORA hub for Resident Evil Village players.','resident-evil-village',true),
 ('game-phasmophobia','Phasmophobia','Official LAVORA hub for Phasmophobia players.','phasmophobia',true),
 ('game-valheim','Valheim','Official LAVORA hub for Valheim players.','valheim',true),
 ('game-ark-survival-ascended','ARK: Survival Ascended','Official LAVORA hub for ARK: Survival Ascended players.','ark-survival-ascended',true),
 ('game-rust','Rust','Official LAVORA hub for Rust players.','rust',true),
 ('game-terraria','Terraria','Official LAVORA hub for Terraria players.','terraria',true),
 ('game-the-last-of-us-part-ii','The Last of Us Part II','Official LAVORA hub for The Last of Us Part II players.','the-last-of-us-part-ii',true),
 ('game-god-of-war','God of War','Official LAVORA hub for God of War players.','god-of-war',true),
 ('game-hogwarts-legacy','Hogwarts Legacy','Official LAVORA hub for Hogwarts Legacy players.','hogwarts-legacy',true),
 ('game-baldurs-gate-3','Baldur''s Gate 3','Official LAVORA hub for Baldur''s Gate 3 players.','baldurs-gate-3',true),
 ('game-the-witcher-3','The Witcher 3','Official LAVORA hub for The Witcher 3 players.','the-witcher-3',true),
 ('game-destiny-2','Destiny 2','Official LAVORA hub for Destiny 2 players.','destiny-2',true),
 ('game-halo-infinite','Halo Infinite','Official LAVORA hub for Halo Infinite players.','halo-infinite',true),
 ('game-battlefield-2042','Battlefield 2042','Official LAVORA hub for Battlefield 2042 players.','battlefield-2042',true),
 ('game-pubg-battlegrounds','PUBG: Battlegrounds','Official LAVORA hub for PUBG: Battlegrounds players.','pubg-battlegrounds',true),
 ('game-wild-rift','League of Legends: Wild Rift','Official LAVORA hub for League of Legends: Wild Rift players.','wild-rift',true),
 ('game-honor-of-kings','Honor of Kings','Official LAVORA hub for Honor of Kings players.','honor-of-kings',true),
 ('game-smite','Smite','Official LAVORA hub for Smite players.','smite',true),
 ('game-need-for-speed-unbound','Need for Speed Unbound','Official LAVORA hub for Need for Speed Unbound players.','need-for-speed-unbound',true),
 ('game-gran-turismo-7','Gran Turismo 7','Official LAVORA hub for Gran Turismo 7 players.','gran-turismo-7',true),
 ('game-mario-kart-8','Mario Kart 8 Deluxe','Official LAVORA hub for Mario Kart 8 Deluxe players.','mario-kart-8',true),
 ('game-animal-crossing-nh','Animal Crossing: New Horizons','Official LAVORA hub for Animal Crossing: New Horizons players.','animal-crossing-nh',true),
 ('game-cities-skylines-2','Cities: Skylines II','Official LAVORA hub for Cities: Skylines II players.','cities-skylines-2',true),
 ('game-football-manager-25','Football Manager 2025','Official LAVORA hub for Football Manager 2025 players.','football-manager-25',true),
 ('game-street-fighter-6','Street Fighter 6','Official LAVORA hub for Street Fighter 6 players.','street-fighter-6',true),
 ('game-mortal-kombat-1','Mortal Kombat 1','Official LAVORA hub for Mortal Kombat 1 players.','mortal-kombat-1',true),
 ('game-super-smash-bros-ultimate','Super Smash Bros. Ultimate','Official LAVORA hub for Super Smash Bros. Ultimate players.','super-smash-bros-ultimate',true),
 ('game-fall-guys','Fall Guys','Official LAVORA hub for Fall Guys players.','fall-guys',true),
 ('game-gartic-phone','Gartic Phone','Official LAVORA hub for Gartic Phone players.','gartic-phone',true),
 ('game-rec-room','Rec Room','Official LAVORA hub for Rec Room players.','rec-room',true),
 ('game-chess','Chess.com','Official LAVORA hub for Chess.com players.','chess',true),
 ('game-clash-of-clans','Clash of Clans','Official LAVORA hub for Clash of Clans players.','clash-of-clans',true),
 ('game-age-of-empires-ii','Age of Empires II','Official LAVORA hub for Age of Empires II players.','age-of-empires-ii',true),
 ('game-civilization-vi','Sid Meier''s Civilization VI','Official LAVORA hub for Sid Meier''s Civilization VI players.','civilization-vi',true),
 ('game-starcraft-ii','StarCraft II','Official LAVORA hub for StarCraft II players.','starcraft-ii',true),
 ('game-rainbow-six-mobile','Rainbow Six Mobile','Official LAVORA hub for Rainbow Six Mobile players.','rainbow-six-mobile',true),
 ('game-hitman-3','HITMAN 3','Official LAVORA hub for HITMAN 3 players.','hitman-3',true),
 ('game-assassins-creed-valhalla','Assassin''s Creed Valhalla','Official LAVORA hub for Assassin''s Creed Valhalla players.','assassins-creed-valhalla',true),
 ('game-red-dead-redemption-2','Red Dead Redemption 2','Official LAVORA hub for Red Dead Redemption 2 players.','red-dead-redemption-2',true),
 ('game-monster-hunter-world','Monster Hunter World','Official LAVORA hub for Monster Hunter World players.','monster-hunter-world',true),
 ('game-sea-of-thieves','Sea of Thieves','Official LAVORA hub for Sea of Thieves players.','sea-of-thieves',true),
 ('game-it-takes-two','It Takes Two','Official LAVORA hub for It Takes Two players.','it-takes-two',true),
 ('game-ea-sports-college-football','EA SPORTS College Football','Official LAVORA hub for EA SPORTS College Football players.','ea-sports-college-football',true),
 ('game-nba-2k25','NBA 2K25','Official LAVORA hub for NBA 2K25 players.','nba-2k25',true),
 ('game-madden-nfl-25','Madden NFL 25','Official LAVORA hub for Madden NFL 25 players.','madden-nfl-25',true),
 ('game-ea-sports-ufc-5','EA SPORTS UFC 5','Official LAVORA hub for EA SPORTS UFC 5 players.','ea-sports-ufc-5',true),
 ('game-project-zomboid','Project Zomboid','Official LAVORA hub for Project Zomboid players.','project-zomboid',true),
 ('game-subnautica','Subnautica','Official LAVORA hub for Subnautica players.','subnautica',true),
 ('game-raft','Raft','Official LAVORA hub for Raft players.','raft',true),
 ('game-no-mans-sky','No Man''s Sky','Official LAVORA hub for No Man''s Sky players.','no-mans-sky',true),
 ('game-pokemon-unite','PokÃ©mon UNITE','Official LAVORA hub for PokÃ©mon UNITE players.','pokemon-unite',true),
 ('game-marvel-rivals','Marvel Rivals','Official LAVORA hub for Marvel Rivals players.','marvel-rivals',true),
 ('game-valorant-mobile','Valorant Mobile','Official LAVORA hub for Valorant Mobile players.','valorant-mobile',true),
 ('game-the-finals','THE FINALS','Official LAVORA hub for THE FINALS players.','the-finals',true),
 ('game-helldivers-2','Helldivers 2','Official LAVORA hub for Helldivers 2 players.','helldivers-2',true),
 ('game-payday-3','PAYDAY 3','Official LAVORA hub for PAYDAY 3 players.','payday-3',true),
 ('game-left-4-dead-2','Left 4 Dead 2','Official LAVORA hub for Left 4 Dead 2 players.','left-4-dead-2',true),
 ('game-dead-space','Dead Space','Official LAVORA hub for Dead Space players.','dead-space',true),
 ('game-lethal-company','Lethal Company','Official LAVORA hub for Lethal Company players.','lethal-company',true),
 ('game-risk-of-rain-2','Risk of Rain 2','Official LAVORA hub for Risk of Rain 2 players.','risk-of-rain-2',true),
 ('game-hades','Hades','Official LAVORA hub for Hades players.','hades',true),
 ('game-celeste','Celeste','Official LAVORA hub for Celeste players.','celeste',true),
 ('game-hollow-knight','Hollow Knight','Official LAVORA hub for Hollow Knight players.','hollow-knight',true),
 ('game-elden-ring-nightreign','Elden Ring Nightreign','Official LAVORA hub for Elden Ring Nightreign players.','elden-ring-nightreign',true),
 ('game-dark-souls-iii','Dark Souls III','Official LAVORA hub for Dark Souls III players.','dark-souls-iii',true),
 ('game-persona-5-royal','Persona 5 Royal','Official LAVORA hub for Persona 5 Royal players.','persona-5-royal',true),
 ('game-final-fantasy-xiv','Final Fantasy XIV','Official LAVORA hub for Final Fantasy XIV players.','final-fantasy-xiv',true),
 ('game-world-of-warcraft','World of Warcraft','Official LAVORA hub for World of Warcraft players.','world-of-warcraft',true),
 ('game-dofus','Dofus','Official LAVORA hub for Dofus players.','dofus',true),
 ('game-lineage-2m','Lineage 2M','Official LAVORA hub for Lineage 2M players.','lineage-2m',true),
 ('game-royal-match','Royal Match','Official LAVORA hub for Royal Match players.','royal-match',true),
 ('game-candy-crush-saga','Candy Crush Saga','Official LAVORA hub for Candy Crush Saga players.','candy-crush-saga',true),
 ('game-wordle','Wordle','Official LAVORA hub for Wordle players.','wordle',true),
 ('game-tetris-effect','Tetris Effect','Official LAVORA hub for Tetris Effect players.','tetris-effect',true),
 ('game-portal-2','Portal 2','Official LAVORA hub for Portal 2 players.','portal-2',true),
 ('game-wuthering-waves','Wuthering Waves','Official LAVORA hub for Wuthering Waves players.','wuthering-waves',true),
 ('game-zenless-zone-zero','Zenless Zone Zero','Official LAVORA hub for Zenless Zone Zero players.','zenless-zone-zero',true),
 ('game-call-of-duty-warzone','Call of Duty: Warzone','Official LAVORA hub for Call of Duty: Warzone players.','call-of-duty-warzone',true),
 ('game-xdefiant','XDefiant','Official LAVORA hub for XDefiant players.','xdefiant',true),
 ('game-palworld','Palworld','Official LAVORA hub for Palworld players.','palworld',true),
 ('game-once-human','Once Human','Official LAVORA hub for Once Human players.','once-human',true),
 ('game-stumble-guys','Stumble Guys','Official LAVORA hub for Stumble Guys players.','stumble-guys',true),
 ('game-pokemon-go','PokÃ©mon GO','Official LAVORA hub for PokÃ©mon GO players.','pokemon-go',true),
 ('game-pokemon-scarlet-violet','PokÃ©mon Scarlet & Violet','Official LAVORA hub for PokÃ©mon Scarlet & Violet players.','pokemon-scarlet-violet',true),
 ('game-splatoon-3','Splatoon 3','Official LAVORA hub for Splatoon 3 players.','splatoon-3',true),
 ('game-overwatch','Overwatch','Official LAVORA hub for Overwatch players.','overwatch',true),
 ('game-dungeon-fighter-online','Dungeon Fighter Online','Official LAVORA hub for Dungeon Fighter Online players.','dungeon-fighter-online',true),
 ('game-warframe','Warframe','Official LAVORA hub for Warframe players.','warframe',true),
 ('game-the-elder-scrolls-online','The Elder Scrolls Online','Official LAVORA hub for The Elder Scrolls Online players.','the-elder-scrolls-online',true),
 ('game-final-fantasy-xvi','Final Fantasy XVI','Official LAVORA hub for Final Fantasy XVI players.','final-fantasy-xvi',true),
 ('game-palia','Palia','Official LAVORA hub for Palia players.','palia',true),
 ('game-the-legend-of-zelda-totk','Zelda: Tears of the Kingdom','Official LAVORA hub for Zelda: Tears of the Kingdom players.','the-legend-of-zelda-totk',true),
 ('game-the-legend-of-zelda-eow','Zelda: Echoes of Wisdom','Official LAVORA hub for Zelda: Echoes of Wisdom players.','the-legend-of-zelda-eow',true),
 ('game-honkai-star-rail','Honkai: Star Rail','Official LAVORA hub for Honkai: Star Rail players.','honkai-star-rail',true),
 ('game-teamfight-tactics','Teamfight Tactics','Official LAVORA hub for Teamfight Tactics players.','teamfight-tactics',true),
 ('game-ea-sports-fc-26','EA SPORTS FC 26','Official LAVORA hub for EA SPORTS FC 26 players.','ea-sports-fc-26',true),
 ('game-nba-2k26','NBA 2K26','Official LAVORA hub for NBA 2K26 players.','nba-2k26',true),
 ('game-marvel-snap','MARVEL SNAP','Official LAVORA hub for MARVEL SNAP players.','marvel-snap',true),
 ('game-rocket-racing','Rocket Racing','Official LAVORA hub for Rocket Racing players.','rocket-racing',true),
 ('game-the-king-of-fighters-xv','The King of Fighters XV','Official LAVORA hub for The King of Fighters XV players.','the-king-of-fighters-xv',true),
 ('game-sea-of-stars','Sea of Stars','Official LAVORA hub for Sea of Stars players.','sea-of-stars',true),
 ('game-the-elder-scrolls-v-skyrim','The Elder Scrolls V: Skyrim','Official LAVORA hub for The Elder Scrolls V: Skyrim players.','the-elder-scrolls-v-skyrim',true),
 ('game-limbus-company','Limbus Company','Official LAVORA hub for Limbus Company players.','limbus-company',true),
 ('game-8-ball-pool','8 Ball Pool','Official LAVORA hub for 8 Ball Pool players.','8-ball-pool',true),
 ('game-arc-raiders','ARC Raiders','Official LAVORA hub for ARC Raiders players.','arc-raiders',true),
 ('game-block-blast','Block Blast!','Official LAVORA hub for Block Blast! players.','block-blast',true),
 ('game-call-of-duty','Call of Duty','Official LAVORA hub for Call of Duty players.','call-of-duty',true),
 ('game-coin-master','Coin Master','Official LAVORA hub for Coin Master players.','coin-master',true),
 ('game-color-block-jam','Color Block Jam','Official LAVORA hub for Color Block Jam players.','color-block-jam',true),
 ('game-count-masters','Count Masters','Official LAVORA hub for Count Masters players.','count-masters',true),
 ('game-deadlock','Deadlock','Official LAVORA hub for Deadlock players.','deadlock',true),
 ('game-delta-force','Delta Force','Official LAVORA hub for Delta Force players.','delta-force',true),
 ('game-gardenscapes','Gardenscapes','Official LAVORA hub for Gardenscapes players.','gardenscapes',true),
 ('game-geometry-dash','Geometry Dash','Official LAVORA hub for Geometry Dash players.','geometry-dash',true),
 ('game-hades-2','Hades II','Official LAVORA hub for Hades II players.','hades-2',true),
 ('game-hay-day','Hay Day','Official LAVORA hub for Hay Day players.','hay-day',true),
 ('game-hole-io','Hole.io','Official LAVORA hub for Hole.io players.','hole-io',true),
 ('game-homescapes','Homescapes','Official LAVORA hub for Homescapes players.','homescapes',true),
 ('game-ludo-king','Ludo King','Official LAVORA hub for Ludo King players.','ludo-king',true),
 ('game-magic-tiles-3','Magic Tiles 3','Official LAVORA hub for Magic Tiles 3 players.','magic-tiles-3',true),
 ('game-monopoly-go','MONOPOLY GO!','Official LAVORA hub for MONOPOLY GO! players.','monopoly-go',true),
 ('game-monster-hunter-outlanders','Monster Hunter Outlanders','Official LAVORA hub for Monster Hunter Outlanders players.','monster-hunter-outlanders',true),
 ('game-monster-hunter-wilds','Monster Hunter Wilds','Official LAVORA hub for Monster Hunter Wilds players.','monster-hunter-wilds',true),
 ('game-my-talking-tom-2','My Talking Tom 2','Official LAVORA hub for My Talking Tom 2 players.','my-talking-tom-2',true),
 ('game-nba-2k','NBA 2K','Official LAVORA hub for NBA 2K players.','nba-2k',true),
 ('game-nba-2k-mobile','NBA 2K Mobile','Official LAVORA hub for NBA 2K Mobile players.','nba-2k-mobile',true),
 ('game-path-of-exile','Path of Exile','Official LAVORA hub for Path of Exile players.','path-of-exile',true),
 ('game-pizza-ready','Pizza Ready!','Official LAVORA hub for Pizza Ready! players.','pizza-ready',true),
 ('game-pokemon-tcg-pocket','PokÃ©mon TCG Pocket','Official LAVORA hub for PokÃ©mon TCG Pocket players.','pokemon-tcg-pocket',true),
 ('game-raid-shadow-legends','RAID: Shadow Legends','Official LAVORA hub for RAID: Shadow Legends players.','raid-shadow-legends',true),
 ('game-snake-clash','Snake Clash','Official LAVORA hub for Snake Clash players.','snake-clash',true),
 ('game-subway-surfers','Subway Surfers','Official LAVORA hub for Subway Surfers players.','subway-surfers',true),
 ('game-subway-surfers-city','Subway Surfers City','Official LAVORA hub for Subway Surfers City players.','subway-surfers-city',true),
 ('game-team-fortress-2','Team Fortress 2','Official LAVORA hub for Team Fortress 2 players.','team-fortress-2',true),
 ('game-temple-run-2','Temple Run 2','Official LAVORA hub for Temple Run 2 players.','temple-run-2',true),
 ('game-township','Township','Official LAVORA hub for Township players.','township',true),
 ('game-uno','UNO!','Official LAVORA hub for UNO! players.','uno',true),
 ('game-vita-mahjong','Vita Mahjong','Official LAVORA hub for Vita Mahjong players.','vita-mahjong',true),
 ('game-whiteout-survival','Whiteout Survival','Official LAVORA hub for Whiteout Survival players.','whiteout-survival',true)
on conflict(slug) do update set name=excluded.name, description=excluded.description, game_slug=excluded.game_slug, is_official=true where public.communities.is_official;
