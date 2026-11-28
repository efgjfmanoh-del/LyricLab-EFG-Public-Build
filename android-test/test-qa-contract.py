import pathlib, tempfile, hashlib, importlib.util
root=pathlib.Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location("manifest",root/"qa-manifest.py")
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
assert m.PACKAGE=="com.lyriclab.efg.qa"
assert m.CERT=="41e11a5e0087719f7fdf3f6854a68759a13a057c6d29a6c2e22be45f7f49dcee"
java=(root/"app/src/main/java/com/lyriclab/efg/qa/UpdateCenter.java").read_text()
assert m.CERT in java and m.PACKAGE in java and "LyricLab-QA.apk" in java
assert "LyricLab-EFG-Public-Build" in java and "LyricLab-EFG-Updates" not in java
with tempfile.TemporaryDirectory() as d:
 p=pathlib.Path(d); a=p/"LyricLab-QA.apk"; a.write_bytes(b"fixture")
 (p/"badging.txt").write_text("package: name='com.lyriclab.efg.qa' versionCode='100' versionName='0.1.0'")
 (p/"signature.txt").write_text(f"Signer #1 certificate SHA-256 digest: {m.CERT}\nVerified using v2 scheme (APK Signature Scheme v2): true\nNumber of signers: 1\n")
 (p/"SHA256SUMS.txt").write_text(hashlib.sha256(a.read_bytes()).hexdigest()+"  LyricLab-QA.apk\n")
 assert m.build(p)["versionCode"]==100
 a.write_bytes(b"tampered")
 try: m.build(p); raise AssertionError("accepted corrupted artifact")
 except ValueError: pass
print("QA package, certificate, manifest and tamper guard passed (synthetic fixture)")
