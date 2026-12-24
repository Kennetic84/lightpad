# Lightpad – fast regel for alle Claude-sessioner

Kenneth arbejder med Lightpad fra to steder: chatten på telefonen (planlægning, hjemmeside, plugins) og Claude Code på PC'en på DYNAMO (test i Resolume, rettelser på stedet). De to kan ikke se hinandens samtaler. GitHub er det eneste, de deler.

**Start altid med** at hente nyeste kode (`git pull`) og læse `docs/resolume-status.md`.

**Slut altid med** at opdatere `docs/resolume-status.md` (hvad der er lavet, hvad der virker, hvad der driller, hvad der mangler), committe og pushe.

Andre regler:
- Gå aldrig tilbage til en ældre version. Byg videre fra det nyeste på GitHub.
- Omdøb eller fjern ikke plugin-parametre (gemte kompositioner bruger navnene). Nye parametre tilføjes til sidst.
- To parametre i samme plugin må aldrig have samme navn (det får Resolume til at crashe).
- Svar Kenneth på dansk, kort og i punktform.
