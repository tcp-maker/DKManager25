import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LEAGUES } from '../data/leagues';
import { getTeamSquad } from '../data/players';
import { projectAiSquad } from './aiSquadDevelopment';

const team = LEAGUES[0].teams[0];
const roster = getTeamSquad(team);

describe('AP3-U1.2 deterministic AI career progression', () => {
  it('does not alter the canonical roster in season one, week one', () => {
    assert.deepEqual(projectAiSquad(roster, 1, 1), roster);
  });

  it('ages every player once per completed season', () => {
    const next = projectAiSquad(roster, 2, 1);
    assert.deepEqual(next.map(player => player.age), roster.map(player => player.age + 1));
  });

  it('keeps stable player identities and is repeatable', () => {
    const a = projectAiSquad(roster, 3, 10);
    const b = projectAiSquad(roster, 3, 10);
    assert.deepEqual(a, b);
    assert.deepEqual(a.map(player => player.id), roster.map(player => player.id));
    assert.deepEqual(roster.map(player => player.age), getTeamSquad(team).map(player => player.age));
  });

  it('replaces retired players without losing squad depth or positional coverage', () => {
    const veteran = { ...roster[0], age: 38 };
    const next = projectAiSquad([veteran, ...roster.slice(1)], 2, 1);
    assert.equal(next.length, roster.length);
    assert.notEqual(next[0].id, veteran.id);
    assert.ok(next[0].id.includes('-ai-youth-2'));
    assert.equal(next[0].position, veteran.position);
    assert.ok(next[0].age <= 21);
    assert.deepEqual(next, projectAiSquad([veteran, ...roster.slice(1)], 2, 1));
  });

  it('develops skills during the first season for eligible starting players', () => {
    const later = projectAiSquad(roster, 1, 22);
    assert.ok(later.some((player, index) => player.asi !== roster[index].asi ||
      player.development?.remainder !== roster[index].development?.remainder));
  });
});
