#!/usr/bin/env python3
"""Fail if Android provider identities alias, including in the real packaged manifest."""
import os, pathlib, re, subprocess, sys, xml.etree.ElementTree as ET

A = "{http://schemas.android.com/apk/res/android}"
NS = "com.lyriclab.efg"
PKG = "com.lyriclab.efg.qa"
ROOT = pathlib.Path("app/src/main")
EXPECTED = {"updates": NS + ".UpdateFileProvider", "connect": NS + ".ConnectFileProvider"}

def check_source(root):
    providers = root.findall("./application/provider")
    names = [p.attrib[A+"name"] for p in providers]
    assert len(names) == len(set(names)), "Duplicate Android component class"
    for suffix, name in EXPECTED.items():
        matches = [p for p in providers if p.attrib.get(A+"name") == name]
        assert len(matches) == 1, (suffix, matches)
        p = matches[0]
        assert p.attrib[A+"authorities"] in (PKG+"."+suffix, "${applicationId}."+suffix)
        assert p.attrib[A+"exported"] == "false" and p.attrib[A+"grantUriPermissions"] == "true"
        meta = p.findall("meta-data")
        assert len(meta) == 1 and meta[0].attrib[A+"name"] == "android.support.FILE_PROVIDER_PATHS"
        assert meta[0].attrib[A+"resource"] == "@xml/"+("update_paths" if suffix=="updates" else "connect_paths")
        cls = ROOT/"java"/pathlib.Path(*name.split(".")).with_suffix(".java")
        assert cls.is_file() and "extends androidx.core.content.FileProvider" in cls.read_text()
    assert ET.parse(ROOT/"res/xml/connect_paths.xml").getroot().find("cache-path").attrib["path"] == "efg-connect/"

def check_binary(raw):
    blocks = []
    active = None
    indent = -1
    for line in raw.splitlines():
        match = re.match(r"(\s*)E: (\S+)", line)
        if match:
            level = len(match.group(1))
            if active is not None and level <= indent:
                blocks.append(active)
                active = None
            if match.group(2) == "provider":
                active = []
                indent = level
        if active is not None:
            active.append(line)
    if active is not None:
        blocks.append(active)
    def attr(block, name):
        matches = re.findall(r'A: android:'+name+r'\([^)]*\)="([^"]+)"', "\n".join(block))
        return matches[0] if matches else None
    def resource(block):
        matches = re.findall(r'A: android:resource\([^)]*\)=(@0x[0-9a-fA-F]+)', "\n".join(block))
        assert len(matches) == 1, block
        return matches[0]
    names = [attr(b, "name") for b in blocks]
    assert len(names) == len(set(names)), ("Duplicate packaged component", names)
    resources = []
    for suffix, name in EXPECTED.items():
        match = [b for b in blocks if attr(b, "authorities") == PKG+"."+suffix]
        assert len(match) == 1 and attr(match[0], "name") == name, (suffix, match)
        block = "\n".join(match[0])
        assert 'android.support.FILE_PROVIDER_PATHS' in block, block
        assert re.search(r'android:exported\([^)]*\)=\(type 0x12\)0x0\b', block), block
        assert re.search(r'android:grantUriPermissions\([^)]*\)=\(type 0x12\)0xffffffff\b', block), block
        resources.append(resource(match[0]))
    assert len(set(resources)) == 2, "Packaged path resources alias"
    print("Packaged APK: both private providers have distinct component identities, authorities and path resources")

if len(sys.argv) == 1:
    root = ET.parse(ROOT/"AndroidManifest.xml").getroot()
    check_source(root)
    # Reproduce the original regression: two provider entries with the same Android class.
    for p in root.findall("./application/provider"):
        p.set(A+"name","androidx.core.content.FileProvider")
    try:
        check_source(root)
    except AssertionError as e:
        assert "Duplicate Android component class" in str(e)
    else:
        raise AssertionError("Regression fixture was accepted")
    print("Provider identity regression passed; original duplicate class rejected")
else:
    aapt = pathlib.Path(os.environ["ANDROID_HOME"])/"build-tools/35.0.0/aapt"
    raw = subprocess.check_output([str(aapt),"dump","xmltree",sys.argv[1],"AndroidManifest.xml"],text=True)
    check_binary(raw)
