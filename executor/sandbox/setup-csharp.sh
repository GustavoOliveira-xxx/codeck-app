#!/bin/sh
set -eu
DOTNET_ROOT=$(dirname "$(readlink -f "$(command -v dotnet)")")
REF=$(ls -d "$DOTNET_ROOT"/packs/Microsoft.NETCore.App.Ref/8.*/ref/net8.0 | tail -1)
CSC=$(ls "$DOTNET_ROOT"/sdk/8.*/Roslyn/bincore/csc.dll | tail -1)
RUNTIME=$(ls -d "$DOTNET_ROOT"/shared/Microsoft.NETCore.App/8.* | tail -1 | xargs basename)
mkdir -p /opt/cs
for f in "$REF"/*.dll; do echo "-r:$f"; done > /opt/cs/refs.rsp
echo "$CSC" > /opt/cs/csc.path
printf 'global using System;\nglobal using System.Collections.Generic;\nglobal using System.IO;\nglobal using System.Linq;\nglobal using System.Text;\nglobal using System.Threading.Tasks;\n' > /opt/cs/usings.cs
printf '{"runtimeOptions":{"tfm":"net8.0","framework":{"name":"Microsoft.NETCore.App","version":"%s"}}}' "$RUNTIME" > /opt/cs/app.runtimeconfig.json
cat > /usr/local/bin/cs-compile <<'SH'
#!/bin/sh
dotnet "$(cat /opt/cs/csc.path)" -nologo -langversion:latest -target:exe -out:"${CS_OUT:-/tmp}/app.dll" @/opt/cs/refs.rsp /opt/cs/usings.cs "$@"
SH
chmod -R a+rX /opt/cs
chmod a+rx /usr/local/bin/cs-compile
