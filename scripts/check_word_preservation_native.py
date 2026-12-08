"""Independent Word/HTML/review-copy witness for a private real fixture."""
import argparse
from collections import Counter
from hashlib import sha256
from html.parser import HTMLParser
import json
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile

W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
VOID = set('area base br col embed hr img input link meta param source track wbr'.split())

class AnchoredHTML(HTMLParser):
    def __init__(self, html):
        super().__init__(convert_charrefs=True)
        self.stack = []
        self.nodes = {}
        self.feed(html)
        self.close()

    def handle_starttag(self, tag, attrs):
        node = dict(attrs)
        node_id = node.get('data-source-id')
        if node_id:
            assert node_id not in self.nodes, node_id
            node['tag'] = tag
            node['parent'] = next((v['data-source-id'] for v in reversed(self.stack)
                                   if 'data-source-id' in v), None)
            node['text'] = ''
            self.nodes[node_id] = node
        if tag not in VOID:
            self.stack.append(node)

    def handle_endtag(self, tag):
        if tag not in VOID:
            self.stack.pop()

    def handle_data(self, data):
        if self.stack and self.stack[-1].get('data-kind') == 'text':
            self.stack[-1]['text'] += data

def xml_index(root):
    index = {}
    def walk(e, path, parent):
        index[path] = (e, parent)
        siblings = Counter()
        for child in e:
            name = child.tag.split('}')[-1]
            siblings[child.tag] += 1
            walk(child, f'{path}/{name}[{siblings[child.tag]}]', path)
    walk(root, '/' + root.tag.split('}')[-1] + '[1]', None)
    return index

def verify(original, html, ledger, review):
    report = json.loads(ledger.read_text('utf-8'))
    assert sha256(original.read_bytes()).hexdigest() == report['revision']
    assert sha256(html.read_bytes()).hexdigest() == report['htmlSha256']
    target = AnchoredHTML(html.read_text('utf-8')).nodes
    counts = Counter()
    records = report['dispositions']
    limits = Counter(x['reason'] for x in records if x['status'] != 'preserved')
    with ZipFile(original) as source, ZipFile(review) as marked:
        assert {n for n in source.namelist() if not n.endswith('/')} == {
            n for n in marked.namelist() if not n.endswith('/')}
        for part in {r['part'] for r in records}:
            orig = ET.fromstring(source.read(part))
            copy = ET.fromstring(marked.read(part))
            index = xml_index(orig)
            entries = {r['path']: r for r in records if r['part'] == part and r['kind'] != 'exception'}
            semantic = {W+'tbl':'table', W+'tr':'row', W+'tc':'cell', W+'p':'paragraph',
                        W+'t':'text', W+'tab':'text', W+'br':'text', W+'cr':'text'}
            for path, (e, parent) in index.items():
                if e.tag not in semantic or (e.tag == W+'tab' and index[parent][0].tag != W+'r'):
                    continue
                r = entries[path]
                assert r['kind'] == semantic[e.tag] and r['status'] == 'preserved', (part,path)
                node = target[r['id']]
                while parent and parent not in entries:
                    parent = index[parent][1]
                expect_owner = entries[parent]['id'] if parent else None
                assert node['parent'] == expect_owner == r['owner'], (part,path)
                if r['kind'] == 'cell':
                    span = e.find('./'+W+'tcPr/'+W+'gridSpan')
                    assert int(node.get('colspan','1')) == (
                        int(span.get(W+'val')) if span is not None else 1), (part,path)
                if r['kind'] == 'text':
                    raw = {W+'tab':'\t', W+'br':'\n', W+'cr':'\n'}.get(e.tag, e.text or '')
                    assert raw == r['text'] == node['text'], (part,path)
                counts[r['kind']] += 1
            # The review may add only highlight/shading styling, not alter rest of source.
            def before_style(root):
                for owner in root.iter():
                    if owner.tag not in (W+'rPr', W+'tcPr', W+'pPr'):
                        continue
                    for child in list(owner):
                        if child.tag in (W+'highlight', W+'shd'):
                            owner.remove(child)
                for owner in root.iter():
                    for child in list(owner):
                        if child.tag in (W+'rPr',W+'tcPr',W+'pPr') and not len(child) and not child.attrib:
                            owner.remove(child)
                return ET.tostring(root)
            assert before_style(orig) == before_style(copy), part
        for name in source.namelist():
            if not name.endswith('/') and name not in {r['part'] for r in records}:
                assert source.read(name) == marked.read(name), name
    print(json.dumps({'independent_word_to_html_checks': dict(counts),
                      'reported_limits':dict(limits), 'review_structure_unchanged': True}))

if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('original', type=Path)
    p.add_argument('html', type=Path)
    p.add_argument('ledger', type=Path)
    p.add_argument('review', type=Path)
    a = p.parse_args()
    verify(a.original, a.html, a.ledger, a.review)
