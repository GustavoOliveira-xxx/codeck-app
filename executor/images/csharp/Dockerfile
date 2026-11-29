# Imagem do executor para C#: compila com o Roslyn (csc) direto, sem MSBuild nem rede.
FROM mcr.microsoft.com/dotnet/sdk:8.0-alpine
ENV DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=1
RUN REF=$(ls -d /usr/share/dotnet/packs/Microsoft.NETCore.App.Ref/8.*/ref/net8.0 | tail -1) \
 && CSC=$(ls /usr/share/dotnet/sdk/8.*/Roslyn/bincore/csc.dll | tail -1) \
 && mkdir -p /opt/cs \
 && for f in $REF/*.dll; do echo "-r:$f"; done > /opt/cs/refs.rsp \
 && echo "$CSC" > /opt/cs/csc.path \
 && printf 'global using System;\nglobal using System.Collections.Generic;\nglobal using System.IO;\nglobal using System.Linq;\nglobal using System.Text;\nglobal using System.Threading.Tasks;\n' > /opt/cs/usings.cs \
 && printf '{"runtimeOptions":{"tfm":"net8.0","framework":{"name":"Microsoft.NETCore.App","version":"8.0.0"}}}' > /opt/cs/app.runtimeconfig.json \
 && printf '#!/bin/sh\ndotnet "$(cat /opt/cs/csc.path)" -nologo -langversion:latest -target:exe -out:/tmp/app.dll @/opt/cs/refs.rsp /opt/cs/usings.cs "$@"\n' > /usr/local/bin/cs-compile \
 && chmod -R a+rX /opt/cs && chmod a+rx /usr/local/bin/cs-compile
