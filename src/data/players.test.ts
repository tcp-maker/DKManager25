import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LEAGUES } from './leagues';
import {
  MAX_SKILL_INDEX,
  PLAYER_REGISTRY,
  PLAYER_POOL_TARGET,
  SKILL_KEYS,
  TEAM_PLAYER_SEEDS,
  TRANSFER_MARKET_PLAYERS,
  TRANSFER_CATEGORIES,
  calculateASI,
  calculateSquadStrength,
  getCalibratedMatchPerformanceRating,
  getDeterministicPlayerName,
  getTeamSquad,
  getCurrentTeamSquad,
  playerMatchesTransferCategory,
  selectMatchSquad,
  STARTER_PLAYERS,
  normalizePlayer,
  normalizePlayerRecord,
} from './players';
import { getAgeSkillFactor } from '../lib/economy';

const allTeams = LEAGUES.flatMap(league => league.teams);
const normalizeSeedName = (name: string) =>
  name
    .normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase('da-DK');

describe('AP3-U1.2 AI squad and lineup contract', () => {
  it('provides at least 14 players and a complete eleven for every AI club', () => {
    for (const team of allTeams) {
      const squad = getTeamSquad(team);
      const starters = selectMatchSquad(squad);
      assert.ok(squad.length >= 14, `${team.id}: fewer than 14 players`);
      assert.equal(starters.length, 11, `${team.id}: incomplete starting eleven`);
      assert.equal(new Set(starters.map(player => player.id)).size, 11);
      assert.ok(starters.some(player => player.position === 'GK'), `${team.id}: no goalkeeper`);
    }
  });

  it('excludes transferred-out players when selecting the AI eleven', () => {
    const team = allTeams.find(candidate => candidate.id === 'frem')!;
    const original = getTeamSquad(team);
    const sold = original[0];
    const remaining = getCurrentTeamSquad(team, {
      clubId: 'other-club',
      players: { [sold.id]: sold },
    }, {});
    assert.ok(!remaining.some(player => player.id === sold.id));
    assert.equal(remaining.length, original.length - 1);
    assert.ok(!selectMatchSquad(remaining).some(player => player.id === sold.id));
  });

  it('reflects AI starting-eleven changes in calibrated strength', () => {
    const team = allTeams.find(candidate => candidate.id === 'frem')!;
    const baseline = calculateSquadStrength(selectMatchSquad(getTeamSquad(team)));
    const weakened = { ...baseline, midfield: baseline.midfield - 10 };
    assert.ok(
      getCalibratedMatchPerformanceRating(weakened, baseline, team.baseRating, false)
      < getCalibratedMatchPerformanceRating(baseline, baseline, team.baseRating, false),
    );
  });
});

describe('team-specific squad generation', () => {
  it('calibrates each default lineup to its club rating for home and away matches', () => {
    for (const team of allTeams) {
      const baselineStrength = calculateSquadStrength(selectMatchSquad(getTeamSquad(team)));

      assert.equal(
        getCalibratedMatchPerformanceRating(baselineStrength, baselineStrength, team.baseRating, true),
        team.baseRating + 3,
        `${team.id} home rating should include only the standard home advantage`,
      );
      assert.equal(
        getCalibratedMatchPerformanceRating(baselineStrength, baselineStrength, team.baseRating, false),
        team.baseRating,
        `${team.id} away rating should match its club rating`,
      );
    }
  });

  it('keeps lineup quality differences after calibrating to club rating', () => {
    const team = allTeams.find(candidate => candidate.id === 'frem')!;
    const baselineStrength = calculateSquadStrength(selectMatchSquad(getTeamSquad(team)));
    const strongerStrength = { ...baselineStrength, midfield: baselineStrength.midfield + 10 };

    assert.equal(
      getCalibratedMatchPerformanceRating(strongerStrength, baselineStrength, team.baseRating, false),
      team.baseRating + 3,
    );
  });

  it('reports zero strength for an empty squad', () => {
    assert.deepEqual(calculateSquadStrength([]), {
      goalkeeping: 0,
      defense: 0,
      midfield: 0,
      attack: 0,
      overall: 0,
    });
  });

  it('normalizes every non-finite player numeric field without poisoning calculations', () => {
    const source = TRANSFER_MARKET_PLAYERS[0];
    for (const value of [NaN, Infinity, -Infinity]) {
      const skills = { ...source.skills };
      for (const key of SKILL_KEYS) skills[key] = value;
      const player = normalizePlayer({
        ...source, age: value, asi: value, value, salary: value, askingPrice: value,
        skills,
      })!;
      assert.equal(player.age, 24);
      assert.equal(player.askingPrice, undefined);
      for (const field of [player.asi, player.value, player.salary, ...Object.values(player.skills)]) {
        assert.ok(Number.isFinite(field));
      }
      const legacy = normalizePlayer({ id: 'legacy', name: 'Legacy', position: 'FW', rating: value, age: value })!;
      assert.equal(legacy.age, 24);
      assert.ok(Number.isFinite(legacy.value));
      assert.ok(Number.isFinite(legacy.asi));
    }
  });

  it('falls back from invalid roles and rejects invalid positions in saved players', () => {
    const source = TRANSFER_MARKET_PLAYERS[0];
    const malformed = normalizePlayer({
      ...source,
      primaryRole: 'unknown-role',
      secondaryRoles: ['unknown-role'],
      salary: undefined,
    } as unknown as Parameters<typeof normalizePlayer>[0])!;
    assert.equal(malformed.primaryRole, 'striker');
    assert.deepEqual(malformed.secondaryRoles, []);
    assert.ok(Number.isFinite(malformed.salary));
    assert.equal(normalizePlayer({ ...source, position: 'unknown-position' } as unknown as Parameters<typeof normalizePlayer>[0]), null);
    const unsafeValue = normalizePlayer({ ...source, value: Number.MAX_VALUE })!;
    assert.ok(Number.isSafeInteger(unsafeValue.value));
  });

  it('has globally unique playable catalog IDs from the canonical registry, with a separate starter fallback', () => {
    const clubPlayers = allTeams.flatMap(team => getTeamSquad(team));
    const catalog = [...clubPlayers, ...TRANSFER_MARKET_PLAYERS];
    assert.equal(clubPlayers.length, 48 * 17);
    assert.equal(catalog.length, PLAYER_REGISTRY.playerOrder.length);
    assert.equal(new Set(catalog.map(player => player.id)).size, catalog.length);
    assert.equal(new Set([...catalog, ...STARTER_PLAYERS].map(player => player.id)).size, catalog.length + STARTER_PLAYERS.length);
    for (const player of catalog) {
      assert.equal(normalizePlayer(player)?.id, player.id);
    }
  });

  it('preserves every FC København seeded name and its existing generated ID', () => {
    const team = allTeams.find(candidate => candidate.id === 'fckoebenhavn')!;
    const expectedNames = [
      'Diant Ramaj', 'Rúnar Alex Rúnarsson', 'Asger Sørensen', 'Felix Beijmo',
      'Marcos López', 'Birger Meling', 'Rodrigo Huescas', 'William Clem',
      'Alex Král', 'Mads Emil Madsen', 'Magnus Mattsson', 'Thomas Delaney',
      'Mohamed Elyounoussi', 'Thapelo Maseko', 'Andreas Cornelius',
      'Geovanni Vianney Ndjee', 'Viktor Dadason', 'Maher Carrizo',
    ];
    assert.equal(TEAM_PLAYER_SEEDS.fckoebenhavn.length, 18);
    assert.deepEqual(
      expectedNames.map((_, index) => {
        const entry = PLAYER_REGISTRY.playersById[`fckoebenhavn-player-${index + 1}`];
        return [entry.player.id, entry.player.name, entry.source, entry.originClubId];
      }),
      expectedNames.map((name, index) => [`fckoebenhavn-player-${index + 1}`, name, 'repo-seed', 'fckoebenhavn']),
    );
    const squadIds = new Set(getTeamSquad(team).map(player => player.id));
    for (const player of getTeamSquad(team)) {
      assert.equal(PLAYER_REGISTRY.playersById[player.id].clubId, team.id);
    }
    assert.equal(squadIds.size, 17);
  });

  it('migrates duplicate inner IDs and legacy copies deterministically without name deduplication', () => {
    const source = TRANSFER_MARKET_PLAYERS[0];
    const canonical = { ...source, age: 35, asi: 100, value: 765432, salary: 12300 };
    const entries = [
      ['wrong-key', { ...source, age: 20 }],
      ['buy1', canonical],
      ['own_buy1_1_2_1', { ...source, id: 'own_buy1_1_2_1', age: 30 }],
      ['namesake', { ...source, id: 'distinct', name: source.name }],
      ['invalid', null],
    ];
    const migrated = normalizePlayerRecord(Object.fromEntries(entries));
    assert.deepEqual(migrated, normalizePlayerRecord(Object.fromEntries([...entries].reverse())));
    assert.deepEqual(migrated, normalizePlayerRecord(migrated));
    assert.equal(Object.keys(migrated).length, 2);
    assert.equal(migrated.buy1.age, canonical.age);
    assert.equal(migrated.buy1.asi, canonical.asi);
    assert.equal(migrated.buy1.value, canonical.value);
    assert.equal(migrated.buy1.salary, canonical.salary);
    assert.deepEqual(migrated.buy1.skills, canonical.skills);
    assert.equal(migrated.distinct.name, migrated.buy1.name);
    for (const [key, player] of Object.entries(migrated)) {
      assert.equal(key, player.id);
    }
  });

  it('chooses a stable legacy survivor and never treats names or unrelated own IDs as identity', () => {
    const source = TRANSFER_MARKET_PLAYERS[1];
    const migrated = normalizePlayerRecord({
      own_buy2_2_1_1: { ...source, id: 'own_buy2_2_1_1', age: 33 },
      own_buy2_1_1_1: { ...source, id: 'own_buy2_1_1_1', age: 31 },
      own_custom_1: { ...source, id: 'own_custom_1' },
    });
    assert.equal(migrated.buy2.age, 31);
    assert.ok(migrated.own_custom_1);
    assert.deepEqual(migrated, normalizePlayerRecord(migrated));
  });

  it('uses each club-specific pool when a seed list exists', () => {
    const seededClubIds = ['fckoebenhavn', 'broendby', 'midtjylland'];

    for (const teamId of seededClubIds) {
      const team = allTeams.find(candidate => candidate.id === teamId);
      assert.ok(team);
      const squad = getTeamSquad(team);
      const allowed = new Set((TEAM_PLAYER_SEEDS[teamId] ?? []).map(seed => seed.name));

      for (const player of squad) {
        if (allowed.has(player.name)) {
          continue;
        }

        assert.equal(
          player.name,
          getDeterministicPlayerName(player.id),
          `${teamId} generated fallback name does not match deterministic ID mapping: ${player.name}`,
        );
      }
    }
  });

  describe('player name normalization', () => {
    it('replaces multiple talent placeholder names through record normalization', () => {
      const normalized = normalizePlayerRecord({
        talentA: { name: 'Talent 1', position: 'MF' },
        talentB: { name: 'Talent 2', position: 'FW' },
        talentC: { name: 'Talent 10', position: 'DF' },
      });

      assert.equal(normalized.talentA.name, getDeterministicPlayerName('talentA'));
      assert.equal(normalized.talentB.name, getDeterministicPlayerName('talentB'));
      assert.equal(normalized.talentC.name, getDeterministicPlayerName('talentC'));
    });

    it('normalizes whitespace around real player names without changing them', () => {
      const normalized = normalizePlayer({ id: 'custom-player-1', name: '  Kasper   Dolberg  ', position: 'MF' });
      assert.ok(normalized);
      assert.equal(normalized.name, 'Kasper Dolberg');
    });

    it('uses a deterministic fallback name when a save entry is missing a usable name', () => {
      const normalized = normalizePlayer({ id: 'custom-player-2', name: '   ', position: 'FW' });
      assert.ok(normalized);
      assert.equal(normalized.name, getDeterministicPlayerName('custom-player-2'));
    });
  });

  it('returns deterministic squads for repeated calls', () => {
    const team = allTeams.find(candidate => candidate.id === 'fckoebenhavn');
    assert.ok(team);

    const first = getTeamSquad(team);
    const second = getTeamSquad(team);
    assert.deepEqual(first, second);
  });

  it('does not create duplicate names within a squad', () => {
    for (const team of allTeams) {
      const squad = getTeamSquad(team);
      const names = squad.map(player => player.name);
      const uniqueNames = new Set(names.map(name => name.toLocaleLowerCase('da-DK')));
      assert.equal(uniqueNames.size, names.length, `Duplicate names found in ${team.id}`);
    }
  });

  it('does not reuse normalized seeded player names across clubs', () => {
    const seenByClub = new Map<string, string>();

    for (const [teamId, seeds] of Object.entries(TEAM_PLAYER_SEEDS)) {
      for (const seed of seeds) {
        const normalizedName = normalizeSeedName(seed.name);
        const existingTeamId = seenByClub.get(normalizedName);
        assert.equal(
          existingTeamId,
          undefined,
          `Seeded player ${seed.name} is duplicated across ${existingTeamId} and ${teamId}`,
        );
        seenByClub.set(normalizedName, teamId);
      }
    }
  });

  it('keeps the verified Midtjylland attackers and removes stale Brøndby seeds', () => {
    const broendbySeeds = new Set((TEAM_PLAYER_SEEDS.broendby ?? []).map(seed => normalizeSeedName(seed.name)));
    const midtjyllandSeeds = new Set((TEAM_PLAYER_SEEDS.midtjylland ?? []).map(seed => normalizeSeedName(seed.name)));

    assert.equal(midtjyllandSeeds.has(normalizeSeedName('Mikael Uhre')), true);
    assert.equal(midtjyllandSeeds.has(normalizeSeedName('Mileta Rajović')), true);

    for (const staleName of [
      'Mads Hermansen',
      'Sebastian Sebulonsen',
      'Kevin Mensah',
      'Sigurd Rosted',
      'Jacob Rasmussen',
      'Anis Ben Slimane',
      'Håkon Evjen',
      'Mathias Greve',
      'Nicolai Vallys',
      'Yuito Suzuki',
      'Oskar Fallenius',
      'Mathias Kvistgaarden',
      'Andreas Maxsø',
    ]) {
      assert.equal(broendbySeeds.has(normalizeSeedName(staleName)), false, `${staleName} should not stay in Brøndby's 2026 seed list`);
    }

    for (const currentName of [
      'Gavin Beavers',
      'Luis Binks',
      'Jordi Vanlerberghe',
      'Oliver Villadsen',
      'Marko Divković',
      'Mats Köhlert',
      'Bartosz Slisz',
      'Casper Winther',
      'Daniel Wass',
      'Max Ejdum',
      'Mads Frøkjær-Jensen',
      'Olti Hyseni',
      'Sho Fukuda',
      'Patrick Mortensen',
      'Emmanuel Dennis',
      'Jacob Ambæk',
    ]) {
      assert.equal(broendbySeeds.has(normalizeSeedName(currentName)), true, `${currentName} should be seeded for Brøndby`);
    }
  });

  it('supports legacy team-id aliases through canonical lookup', () => {
    const canonicalTeam = allTeams.find(candidate => candidate.id === 'nykoebing');
    assert.ok(canonicalTeam);
    const aliasTeam = { ...canonicalTeam, id: 'lolland' };

    assert.deepEqual(getTeamSquad(aliasTeam), getTeamSquad(canonicalTeam));
  });

  it('keeps player fields and value/salary-driving calculations intact', () => {
    const team = allTeams.find(candidate => candidate.id === 'fckoebenhavn');
    assert.ok(team);

    const player = getTeamSquad(team)[0];
    assert.ok(player.id.length > 0);
    assert.ok(player.name.length > 0);
    assert.ok(player.age > 0);
    assert.ok(player.value > 0);
    assert.ok(player.salary > 0);
    assert.equal(calculateASI(player.skills), player.asi);

    for (const skill of SKILL_KEYS) {
      assert.equal(typeof player.skills[skill], 'number');
    }
  });

  it('uses a broad 28-32 peak for player development and wages', () => {
    assert.equal(getAgeSkillFactor(28), 1);
    assert.equal(getAgeSkillFactor(29), 1);
    assert.equal(getAgeSkillFactor(30), 1);
    assert.equal(getAgeSkillFactor(31), 1);
    assert.equal(getAgeSkillFactor(32), 1);
    assert.ok(getAgeSkillFactor(28) > getAgeSkillFactor(20));
    assert.ok(getAgeSkillFactor(30) > getAgeSkillFactor(38));
  });

  it('keeps every absolute skill at or below the 100-point ceiling and varies synthetic transfers', () => {
    const transferPlayers = TRANSFER_MARKET_PLAYERS.filter(player =>
      PLAYER_REGISTRY.playersById[player.id].source === 'synthetic');
    assert.ok(transferPlayers.length > 200);
    assert.ok(PLAYER_POOL_TARGET >= 1200);

    const ages = new Set(transferPlayers.map(player => player.age));
    assert.ok(ages.size >= 10);
    for (const player of transferPlayers) {
      assert.ok(player.asi >= 1 && player.asi <= MAX_SKILL_INDEX);
      for (const skill of SKILL_KEYS) {
        assert.ok(player.skills[skill] >= 1 && player.skills[skill] <= MAX_SKILL_INDEX);
      }
    }
  });

  it('selects at most 11 match players with priority before ASI', () => {
    const squad = getTeamSquad(allTeams.find(candidate => candidate.id === 'fckoebenhavn')!);
    const prioritized = squad.map((player, index) => ({
      ...player,
      matchPriority: index < 11 ? (index % 3 + 1) as 1 | 2 | 3 : undefined,
    }));
    const matchSquad = selectMatchSquad(prioritized);

    assert.equal(matchSquad.length, 11);
    assert.ok(matchSquad.every(player => prioritized.some(candidate => candidate.id === player.id)));
    assert.equal(matchSquad.filter(player => player.position === 'GK').length, 1);
    assert.equal(matchSquad.filter(player => player.position === 'DF').length, 4);
    assert.equal(matchSquad.filter(player => player.position === 'MF').length, 4);
    assert.equal(matchSquad.filter(player => player.position === 'FW').length, 2);
  });

  it('categorizes transfer players by goalkeeper, defender, full-back, wing, midfield and attacking role', () => {
    assert.deepEqual(TRANSFER_CATEGORIES, [
      'all',
      'goalkeepers',
      'defenders',
      'fullbacks',
      'wingers',
      'central-midfielders',
      'attackers',
    ]);

    const roleSets = {
      goalkeepers: TRANSFER_MARKET_PLAYERS.filter(player => player.primaryRole === 'goalkeeper'),
      defenders: TRANSFER_MARKET_PLAYERS.filter(player => player.primaryRole === 'center-back'),
      fullbacks: TRANSFER_MARKET_PLAYERS.filter(player => player.primaryRole === 'full-back'),
      wingers: TRANSFER_MARKET_PLAYERS.filter(player => player.primaryRole === 'winger'),
      'central-midfielders': TRANSFER_MARKET_PLAYERS.filter(player =>
        ['defensive-midfielder', 'central-midfielder', 'attacking-midfielder'].includes(player.primaryRole)),
      attackers: TRANSFER_MARKET_PLAYERS.filter(player =>
        ['striker', 'winger', 'attacking-midfielder'].includes(player.primaryRole)),
    };

    for (const [category, players] of Object.entries(roleSets)) {
      assert.ok(players.length > 0, category);
      assert.ok(players.every(player => playerMatchesTransferCategory(player, category as keyof typeof roleSets)));
    }
  });

  it('keeps transfer market players separate from club squad generation', () => {
    const team = allTeams.find(candidate => candidate.id === 'fckoebenhavn');
    assert.ok(team);

    const squadNames = new Set(getTeamSquad(team).map(player => player.name));
    for (const transferPlayer of TRANSFER_MARKET_PLAYERS) {
      assert.equal(squadNames.has(transferPlayer.name), false);
    }
  });

  it('gives legacy and synthetic transfer players deterministic human-readable names by player id', () => {
    const generatedTransferPlayers = TRANSFER_MARKET_PLAYERS.filter(player =>
      /^buy\d+$/.test(player.id) || PLAYER_REGISTRY.playersById[player.id].source === 'synthetic');
    assert.ok(generatedTransferPlayers.length >= 5);
    for (const transferPlayer of generatedTransferPlayers) {
      assert.equal(transferPlayer.name, getDeterministicPlayerName(transferPlayer.id));
      assert.equal(/(^transferm[aå]l\b|^buy\b|\[fallback\])/i.test(transferPlayer.name), false);
    }
  });
});
