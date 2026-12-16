"""Extract only the verified package's iPhone/simulator XCFramework slices."""
import io
import json
import plistlib
import shutil
import sys
import zipfile
from pathlib import Path

package, destination = Path(sys.argv[1]), Path(sys.argv[2]).resolve()
destination.mkdir(parents=True, exist_ok=True)
with zipfile.ZipFile(package) as outer:
    archive = outer.read('runtimes/ios/native/onnxruntime.xcframework.zip')
    licence = outer.read('LICENSE')
with zipfile.ZipFile(io.BytesIO(archive)) as framework:
    info = plistlib.loads(framework.read('onnxruntime.xcframework/Info.plist'))
    libraries = [lib for lib in info['AvailableLibraries']
                 if lib['SupportedPlatform'] == 'ios'
                 and lib.get('SupportedPlatformVariant') in (None, 'simulator')]
    assert any('SupportedPlatformVariant' not in lib and 'arm64' in lib['SupportedArchitectures'] for lib in libraries)
    assert any(lib.get('SupportedPlatformVariant') == 'simulator' and 'arm64' in lib['SupportedArchitectures'] for lib in libraries)
    prefixes = tuple('onnxruntime.xcframework/' + lib['LibraryIdentifier'] + '/' for lib in libraries)
    for entry in framework.infolist():
        if entry.is_dir() or not entry.filename.startswith(prefixes):
            continue
        output = (destination / entry.filename).resolve()
        if destination not in output.parents:
            raise ValueError('Framework archive path escaped its destination')
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_bytes(framework.read(entry))
    info['AvailableLibraries'] = libraries
    (destination / 'onnxruntime.xcframework/Info.plist').write_bytes(plistlib.dumps(info))
headers = destination / 'Headers'
headers.mkdir(exist_ok=True)
for source in (destination / 'onnxruntime.xcframework/ios-arm64/onnxruntime.framework/Headers').glob('*.h'):
    shutil.copyfile(source, headers / source.name)
for name in ('onnxruntime_c_api.h', 'onnxruntime_cxx_api.h', 'onnxruntime_cxx_inline.h', 'coreml_provider_factory.h'):
    assert (headers / name).is_file(), 'Missing native header: ' + name
(destination / 'LICENSE').write_bytes(licence)
print(json.dumps({'nativeRuntimeExtracted': True, 'platformSlices': [lib['LibraryIdentifier'] for lib in libraries], 'headers': len(list(headers.glob('*.h')))}))
