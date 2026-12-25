import test from 'node:test';
import assert from 'node:assert/strict';
import {parseMetricLabel,parseInitiativeMetric,careerTimeline,comparableBubbleSize,dotMatrixGeometry,editorialDotGeometry,cefrLevel,infographicEnabled} from '../jss/infographic.js';
test('visual style is opt-in and never affects ATS',()=>{assert.equal(infographicEnabled({}),false);assert.equal(infographicEnabled({visualStyle:'infographic'}),true);assert.equal(infographicEnabled({visualStyle:'infographic',atsMode:true}),false);});
test('explicit percentages and counts retain approximate and lower-bound semantics',()=>{const p=parseMetricLabel('~66% LESS DUPLICATION').primary;assert.equal(p.value,66);assert.equal(p.kind,'percent');assert.equal(p.display,'≈66%');const m=parseMetricLabel('40+ ENGINEERS · 3 TEAMS');assert.equal(m.primary.lowerBound,true);assert.equal(m.primary.value,40);assert.equal(m.secondary[0].value,3);assert.equal(parseMetricLabel('150% REDUCTION'),null);assert.equal(parseMetricLabel('DATA & AI'),null);});
test('bubble radii scale by square root, so area is proportional',()=>{assert.equal(comparableBubbleSize(25,100),.5);assert.equal(comparableBubbleSize(0,100),0);});
test('career durations use month ranges and retain gaps/overlaps',()=>{const now=new Date('2026-12-24T00:00:00Z');const t=careerTimeline([{role:'A',dates:'Apr 2024 – Present'},{role:'B',dates:'Jan 2022 – Apr 2024'},{role:'C',dates:'Jun 2021 – Mar 2022'}],now);assert.equal(t.lanes,2);assert.equal(t.endLabel,'Present');assert.equal(t.ranges[0].startYear,2021);assert.ok(t.ranges[2].width>t.ranges[0].width);assert.equal(careerTimeline([{dates:'2022 – Present'}],now),null);});
test('CEFR uses six recognised levels without ratings for Native',()=>{assert.equal(cefrLevel('C1'),5);assert.equal(cefrLevel('A1'),1);assert.equal(cefrLevel('Native'),0);});

test('initiative counters extract only explicitly labelled count suffixes',()=>{const p=parseInitiativeMetric('Event facilitators · 1 event facilitated');assert.equal(p.name,'Event facilitators');assert.equal(p.metric.value,1);assert.equal(p.metric.unit,'event facilitated');assert.equal(parseInitiativeMetric('AI & Data Community'),null);assert.equal(parseInitiativeMetric('AI · 50% coverage'),null);assert.equal(parseInitiativeMetric('AI · 2026'),null);});

test('unit graphics respect the same compact chart slot for every supported count',()=>{for(let n=1;n<=60;n++){const {columns,size,gap}=dotMatrixGeometry(n),rows=Math.ceil(n/columns);assert.ok(columns*size+(columns-1)*gap<=60);assert.ok(rows*size+(rows-1)*gap<=48);}assert.equal(dotMatrixGeometry(61),null);assert.equal(dotMatrixGeometry(2.5),null);});

test('compact editorial count matrix fits its number badge without hiding any unit',()=>{
    for(let n=1;n<=60;n++){
        const {columns,size,gap}=editorialDotGeometry(n),rows=Math.ceil(n/columns);
        assert.ok(columns*size+(columns-1)*gap<=48);
        assert.ok(rows*size+(rows-1)*gap<=20);
    }
    assert.equal(editorialDotGeometry(0),null);
    assert.equal(editorialDotGeometry(61),null);
});
