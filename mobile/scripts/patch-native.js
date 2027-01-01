// Idempotent native-permission patch. android/ and ios/ are generated (gitignored), so this re-applies after `cap add` / regeneration.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
function patch(file, test, fn) {
  if (!fs.existsSync(file)) return console.log('skip (not generated):', path.relative(root, file));
  const t = fs.readFileSync(file, 'utf8');
  if (test(t)) return console.log('already patched:', path.relative(root, file));
  fs.writeFileSync(file, fn(t)); console.log('patched:', path.relative(root, file));
}
patch(path.join(root, 'android/app/src/main/AndroidManifest.xml'), t => t.includes('android.permission.CAMERA'),
  t => t.replace(/<\/manifest>\s*$/, '    <uses-permission android:name="android.permission.CAMERA" />\n    <uses-feature android:name="android.hardware.camera" android:required="false" />\n</manifest>\n'));
patch(path.join(root, 'ios/App/App/Info.plist'), t => t.includes('NSCameraUsageDescription'),
  t => t.replace(/<\/dict>\s*<\/plist>\s*$/, '\t<key>NSCameraUsageDescription</key>\n\t<string>Olivia uses the camera to scan drug barcodes.</string>\n</dict>\n</plist>\n'));
