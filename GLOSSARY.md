# CityBranch

CityBranch models how passengers leave a venue and compares shuttle dispatch decisions under shared conditions.

## Language

**Dispatch plan**  
The initial allocation of shuttle vehicles among the central hub, East Gate and North Gate.

**Stress case**  
A specified set of crowd, weather and transport service conditions applied to two **dispatch plans**.

**Reference case**

The **stress case** that represents the selected scenario before adding demand, weather or service pressure.

**Paired comparison**  
Two runs of a **stress case** in which both **dispatch plans** serve the same seeded passengers under the same conditions.

**Unboarded passengers**  
People who were assigned to shuttles and had not boarded by the end of the modeled window.

**Worst boarding delay**  
The largest additional time a **dispatch plan** took to finish shuttle boarding compared with the other plan, across **paired comparisons** where both plans had a comparable finish time.
