"""Build COTEGO's historical benchmark from the original Figshare ZIP files."""

import argparse
import csv
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile


LEAGUES = {'England': 'en.1', 'France': 'fr.1', 'Germany': 'de.1', 'Italy': 'it.1', 'Spain': 'es.1'}
SOURCE = 'https://doi.org/10.6084/m9.figshare.c.4415000.v5'
LICENSE = 'https://creativecommons.org/licenses/by/4.0/'


def check_archive(path, expected):
    digest = hashlib.md5()
    with path.open('rb') as archive:
        for chunk in iter(lambda: archive.read(1024 * 1024), b''):
            digest.update(chunk)
    if digest.hexdigest() != expected:
        raise ValueError(f'Checksum mismatch: {path}')


def build_archive(matches_zip, events_zip):
    summary, rows = {}, []
    for name, league in LEAGUES.items():
        with matches_zip.open(f'matches_{name}.json') as file:
            matches = {match['wyId']: match for match in json.load(file) if match['status'] == 'Played'}
        team_counts = {
            match_id: {int(team): {'corners': 0, 'fouls': 0} for team in match['teamsData']}
            for match_id, match in matches.items()
        }
        coverage = {match_id: set() for match_id in matches}
        with events_zip.open(f'events_{name}.json') as file:
            for event in json.load(file):
                match_id, team = event['matchId'], event['teamId']
                if match_id not in matches or event['matchPeriod'] not in {'1H', '2H'}:
                    continue
                coverage[match_id].add(event['matchPeriod'])
                counts = team_counts[match_id].get(team)
                if counts is not None:
                    if event['eventId'] == 3 and event['subEventId'] == 30:
                        counts['corners'] += 1
                    elif event['eventId'] == 2:
                        counts['fouls'] += 1
        league_rows = []
        for match_id, match in sorted(matches.items(), key=lambda row: (row[1]['dateutc'], row[0])):
            if coverage[match_id] != {'1H', '2H'}:
                raise ValueError(f'Missing event coverage for {league} / {match_id}')
            sides = {team['side']: team for team in match['teamsData'].values()}
            home, away = sides['home'], sides['away']
            counts = team_counts[match_id]
            league_rows.append((league, match_id, match['dateutc'], home['teamId'], away['teamId'],
                                home['score'], away['score'], counts[home['teamId']]['corners'],
                                counts[away['teamId']]['corners'], counts[home['teamId']]['fouls'],
                                counts[away['teamId']]['fouls']))
        rows.extend(league_rows)
        summary[league] = {
            'matches': len(league_rows),
            'corners': sum(row[7] + row[8] for row in league_rows),
            'fouls': sum(row[9] + row[10] for row in league_rows),
        }
    return rows, summary


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('matches', type=Path)
    parser.add_argument('events', type=Path)
    args = parser.parse_args()
    check_archive(args.matches, '51d80beb17480919f69a53a0152c2d71')
    check_archive(args.events, '7c20e8647e7eda58d7838a0c7b1ec6ab')
    with ZipFile(args.matches) as matches_zip, ZipFile(args.events) as events_zip:
        rows, summary = build_archive(matches_zip, events_zip)
    root = Path(__file__).resolve().parent.parent
    with (root / 'data/wyscout-2017-18.csv').open('w', newline='', encoding='utf-8') as output:
        writer = csv.writer(output, lineterminator='\n')
        writer.writerow(('league', 'wyscout_match_id', 'kickoff_utc', 'home_team_id', 'away_team_id',
                         'home_goals', 'away_goals', 'home_corners', 'away_corners', 'home_fouls', 'away_fouls'))
        writer.writerows(rows)
    snapshot = {'season': '2017–2018', 'source': SOURCE, 'license': LICENSE, 'leagues': summary}
    (root / 'public/data/wyscout-2017-18.json').write_text(json.dumps(snapshot, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'Imported {len(rows)} matches across {len(summary)} leagues')


if __name__ == '__main__':
    main()
