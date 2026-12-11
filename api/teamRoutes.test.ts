/**
 * The five team-page proxy routes.
 *
 * Each is thin by design, so what is worth testing is the handful of places
 * they are *not* identical to one another: the id guard, the shared cache
 * keys, and the injuries route's server-side filtering.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import injuriesFixture from '../src/data/espn/fixtures/injuries-2026-12-10.json';
import teamFixture from '../src/data/espn/fixtures/team-2-2026-12-10.json';
import byTeamFixture from '../src/data/espn/fixtures/team-stats-byteam-2026-12-10.json';
import { clearCache, espnUrls } from './_lib/espn';
import team from './team';
import teamInjuries from './team-injuries';
import teamNews from './team-news';
import teamSchedule from './team-schedule';
import teamStats from './team-stats';

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

function request(path: string): Request {
  return new Request(`https://courtside.test${path}`);
}

beforeEach(() => {
  clearCache();
  vi.restoreAllMocks();
});

describe('espnUrls for the team page', () => {
  it('points only at ESPN hosts', () => {
    const urls = [
      espnUrls.team('2'),
      espnUrls.teamSchedule('2'),
      espnUrls.teamStats(),
      espnUrls.injuries(),
      espnUrls.teamNews('2'),
    ];

    for (const url of urls) {
      expect(new URL(url).hostname).toMatch(/\.espn\.com$/);
    }
  });

  it('pins no season on the stats table, so it cannot rot at a rollover', () => {
    expect(espnUrls.teamStats()).not.toMatch(/season=/);
  });
});

describe.each([
  ['team', team],
  ['team-schedule', teamSchedule],
  ['team-injuries', teamInjuries],
  ['team-news', teamNews],
])('%s route', (_name, handler) => {
  it('rejects a missing team id', async () => {
    const response = await handler(request('/api/x'));

    expect(response.status).toBe(400);
  });

  it('rejects a team id that is not numeric', async () => {
    // The id goes straight into an upstream URL; anything else is either a
    // typo or someone trying their luck.
    const response = await handler(request('/api/x?team=../../etc'));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ error: 'bad_request' });
  });
});

describe('team route', () => {
  it('fetches and returns the captured payload', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(jsonResponse(teamFixture));

    const response = await team(request('/api/team?team=2'));

    expect(response.status).toBe(200);
    expect(fetchSpy.mock.calls[0]?.[0]).toBe(espnUrls.team('2'));
    await expect(response.json()).resolves.toMatchObject({
      team: { id: '2', abbreviation: 'BOS' },
    });
  });
});

describe('team-stats route', () => {
  it('takes no team id, because a league rank needs the whole league', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(byTeamFixture));

    const response = await teamStats();
    const body = (await response.json()) as { teams: unknown[] };

    expect(response.status).toBe(200);
    expect(body.teams).toHaveLength(30);
  });

  it('serves every team page from one upstream fetch', async () => {
    // One shared cache key, so thirty team pages cost one request rather
    // than thirty of the same request.
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(jsonResponse(byTeamFixture));

    await teamStats();
    await teamStats();
    await teamStats();

    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});

describe('team-injuries route', () => {
  it('returns only the team asked for', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(injuriesFixture));

    const response = await teamInjuries(request('/api/team-injuries?team=1'));
    const body = (await response.json()) as { injuries: { id: string }[] };

    expect(body.injuries).toHaveLength(1);
    expect(body.injuries[0]?.id).toBe('1');
  });

  it('does not send the browser 29 other teams bad news', async () => {
    // The upstream report is about a megabyte. Filtering at the proxy is the
    // difference between that and a few kilobytes on a phone.
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(injuriesFixture));

    const upstreamGroups = injuriesFixture.injuries.length;
    const response = await teamInjuries(request('/api/team-injuries?team=1'));
    const body = (await response.json()) as { injuries: unknown[] };

    expect(upstreamGroups).toBeGreaterThan(1);
    expect(body.injuries.length).toBeLessThan(upstreamGroups);
  });

  it('answers a team with nobody injured, rather than 404ing', async () => {
    // Boston is absent from the captured report entirely, which is how the
    // source says "none" — not an error, and not a missing resource.
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(injuriesFixture));

    const response = await teamInjuries(request('/api/team-injuries?team=2'));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ injuries: [] });
  });

  it('fetches the league report once however many teams ask', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(jsonResponse(injuriesFixture));

    await teamInjuries(request('/api/team-injuries?team=1'));
    await teamInjuries(request('/api/team-injuries?team=30'));

    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});

describe('failing upstream', () => {
  it('reports a schema drift as a 502 naming the field', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResponse({ team: { id: 2 } }), // id should be a string
    );

    const response = await team(request('/api/team?team=2'));

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toMatchObject({
      error: 'schema_validation_failed',
    });
  });

  it('reports an unreachable upstream as a 502', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('network down'));

    const response = await teamNews(request('/api/team-news?team=2'));

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toMatchObject({
      error: 'upstream_unavailable',
    });
  });
});
