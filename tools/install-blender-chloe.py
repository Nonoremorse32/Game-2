import pathlib, shutil, sys
target=pathlib.Path(sys.argv[1]); asset=pathlib.Path('blender-output/chloe-blender.glb')
assert asset.is_file() and asset.stat().st_size<25*1024*1024
shutil.copyfile(asset,target/'assets/chloe-blender.glb')
p=target/'characters.js';s=p.read_text()
old='const fitted=buildVictoriaRig(donor,head),animated=attachHarleyClips(fitted,rig);'
assert s.count(old)==1
s=s.replace(old,"const fitted=await loadRigAsset('assets/chloe-blender.glb'),animated=attachHarleyClips(fitted,rig);")
p.write_text(s)
p=target/'tools/build-release.mjs';s=p.read_text()
old="const characterPath = digestName('characters', 'js', characters);"
assert s.count(old)==1
s=s.replace(old,"const chloeBlender = await readFile('assets/chloe-blender.glb');\nconst chloeBlenderPath = 'assets/' + digestName('chloe-blender','glb',chloeBlender);\ncharacters = replaceMarker(characters, \"'assets/chloe-blender.glb'\", \"'\"+chloeBlenderPath+\"'\");\n"+old)
old="  writeFile('dist/' + barbaraHeadPath, barbaraHead),"
assert s.count(old)==1
s=s.replace(old,old+"\n  writeFile('dist/' + chloeBlenderPath, chloeBlender),")
old="const release = { version, commit,"
assert s.count(old)==1
s=s.replace(old,"const release = { version, commit, chloeBlenderPath, chloeBlenderSha256: digest(chloeBlender),")
p.write_text(s)
p=target/'BUILD_VERSION';p.write_text('.'+str(int(p.read_text().strip()[1:])+1)+'\n')
