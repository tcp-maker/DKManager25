import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LEAGUES } from '../data/leagues';
import { getTeamSquad } from '../data/players';
import { projectAiSquad, hasAiNaturalXI, AI_MIN_SQUAD_SIZE } from './aiSquadDevelopment';
import { RETIREMENT_AGE } from './academyRules';
import type { Player } from '../types/player';

const team = LEAGUES[0].teams[0];
const roster = getTeamSquad(team);
const project = (players: Player[], season: number, week: number, unavailableIds: ReadonlySet<string> = new Set()) =>
  projectAiSquad(players, season, week, team.id, team.baseRating, unavailableIds);

describe('AP3-U1.2 deterministic AI career progression', () => {
  it('does not alter the canonical roster in season one, week one', () => {
    assert.deepEqual(project(roster, 1, 1), roster);
  });

  it('ages every player once per completed season', () => {
    const next = project(roster, 2, 1);
    assert.deepEqual(next.map(player => player.age), roster.map(player => player.age + 1));
  });

  it('keeps stable player identities and is repeatable', () => {
    const a = project(roster, 3, 10);
    const b = project(roster, 3, 10);
    assert.deepEqual(a, b);
    assert.deepEqual(a.map(player => player.id), roster.map(player => player.id));
    assert.deepEqual(roster.map(player => player.age), getTeamSquad(team).map(player => player.age));
  });

  it('replaces retired players without losing squad depth or positional coverage', () => {
    const veteran = { ...roster[0], age: RETIREMENT_AGE - 1 };
    const next = project([veteran, ...roster.slice(1)], 2, 1);
    assert.equal(next.length, roster.length);
    assert.notEqual(next[0].id, veteran.id);
    assert.ok(next[0].id.startsWith('ap3-ai:'+encodeURIComponent(team.id)+':'));
    assert.ok(!next.some(p => p.id === veteran.id));
    assert.ok(hasAiNaturalXI(next));
    assert.ok(next.length >= AI_MIN_SQUAD_SIZE);
    assert.equal(next[0].position, veteran.position);
    assert.ok(next[0].age <= 21);
    assert.deepEqual(next, project([veteran, ...roster.slice(1)], 2, 1));
  });

  it('preserves natural XI and depth when current human or market identities are unavailable', () => {
    const unavailable = new Set(roster.slice(0, 8).map(p=>p.id));
    const result = project(roster, 1, 1, unavailable);
    assert.ok(result.length >= AI_MIN_SQUAD_SIZE);
    assert.ok(hasAiNaturalXI(result));
    assert.ok(result.every(p=>!unavailable.has(p.id)));
    assert.equal(new Set(result.map(p=>p.id)).size,result.length);
    assert.deepEqual(result,project(roster,1,1,unavailable));
  });

  it('develops skills during the first season for eligible starting players', () => {
    const later = project(roster, 1, 22);
    assert.ok(later.some((player, index) => player.asi !== roster[index].asi ||
      player.development?.remainder !== roster[index].development?.remainder));
  });
});
