@echo off
rem Builds model-check.exe with the headers and the small maths code of Valve's public SDK.
rem   build.bat <sdk src folder> <folder for the exe>
setlocal
set SDK=%~1
set OUT=%~2
for /f "usebackq delims=" %%i in (`"%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe" -latest -property installationPath`) do set VS=%%i
call "%VS%\VC\Auxiliary\Build\vcvars64.bat" >nul || exit /b 1
if not exist "%OUT%\obj" mkdir "%OUT%\obj"
set FLAGS=/nologo /MP /O2 /MT /W1 /Zc:threadSafeInit- /Zc:__cplusplus /wd4316 /wd5033 /wd5054 /wd5055 /wd4577 /wd4091 /wd4355 /wd4101
set DEFS=/DWIN32 /D_WIN32 /D_WINDOWS /DNDEBUG /DPLATFORM_64BITS /DWIN64 /D_WIN64 /DCOMPILER_MSVC64 /DCOMPILER_MSVC /DSOURCESDK /DSOURCE_SDK /DVPC /D_CRT_SECURE_NO_DEPRECATE /D_CRT_NONSTDC_NO_DEPRECATE /D_DLL_EXT=.dll /DMEMOVERRIDE_MODULE=model-check
set DIRS=/I"%SDK%\public" /I"%SDK%\public\tier0" /I"%SDK%\public\tier1" /I"%SDK%\public\mathlib" /I"%SDK%\common"
set TIER1=
for %%f in (bitbuf byteswap characterset checksum_crc checksum_md5 commandbuffer convar exprevaluator generichash interface KeyValues mempool memstack rangecheckedvar splitstring stringpool strtools strtools_unicode tier1 utlbinaryblock utlbuffer utlbufferutil utlstring utlsymbol) do call set TIER1=%%TIER1%% "%SDK%\tier1\%%f.cpp"
cl %FLAGS% %DEFS% %DIRS% /c /Fo"%OUT%\obj\\" ^
  "%SDK%\mathlib\mathlib_base.cpp" "%SDK%\mathlib\sseconst.cpp" "%SDK%\mathlib\sse.cpp" "%SDK%\mathlib\powsse.cpp" ^
  "%SDK%\mathlib\vector.cpp" "%SDK%\mathlib\vmatrix.cpp" "%SDK%\mathlib\color_conversion.cpp" "%SDK%\mathlib\anorms.cpp" ^
  "%SDK%\mathlib\lightdesc.cpp" "%SDK%\mathlib\almostequal.cpp" %TIER1% "%SDK%\public\jigglebones.cpp" || exit /b 1
cl %FLAGS% %DEFS% %DIRS% /EHsc /std:c++17 /c /Fo"%OUT%\obj\\" "%~dp0model-check.cpp" || exit /b 1
link /nologo /OUT:"%OUT%\model-check.exe" /SUBSYSTEM:CONSOLE "%OUT%\obj\*.obj" "%SDK%\lib\public\x64\tier0.lib" "%SDK%\lib\public\x64\vstdlib.lib" ^
  user32.lib gdi32.lib advapi32.lib shell32.lib ws2_32.lib rpcrt4.lib winmm.lib legacy_stdio_definitions.lib || exit /b 1
