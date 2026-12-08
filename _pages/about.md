---
permalink: /
layout: home
title: "Buxin She"
description: "Buxin She leads the Intelligent Power Lab at Kansas State University, studying inverter-based resources, grid dynamics, and AI for power systems."
author_profile: false
redirect_from:
  - /about/
  - /about.html
intro: >-
  Buxin She is an Assistant Professor of Electrical and Computer Engineering at [Kansas State University](https://www.k-state.edu/). He leads the **Intelligent Power (IP) Lab**, which develops methods for secure, resilient, and economical power systems with inverter-based resources (IBRs) and artificial intelligence (AI).
honors_highlight: >-
  [IEEE PES Prize Paper Award](#award-ieee) · [PNNL Exceptional Contribution Award](#award-pnnl)
---

<section class="home__section home__overview" aria-labelledby="overview" markdown="1">
## Research and professional leadership
{: #overview}

Before joining K-State, he was a Senior Research Engineer in the [Optimization and Control Group](https://www.pnnl.gov/electricity-infrastructure-buildings-division-groups) at [Pacific Northwest National Laboratory](https://www.pnnl.gov/). At PNNL, he led two U.S. Department of Energy Laboratory Directed Research and Development (LDRD) projects, focusing respectively on resilience analysis of cyber-physical power systems and stability characterization of power-electronics-dominant power systems. He also co-led a project sponsored by the U.S. Department of Energy Wind Energy Technologies Office (WETO).

He serves as Chair of the IEEE Task Force on [*Virtual Inertia Scheduling and Control for IBR-Dominant Power Systems*](https://cmte.ieee.org/pes-visc/) and as Sub-Team Lead of the Modeling Requirements and Data Collection Subteam within the ESIG Large Loads Task Force. He also serves as a subject-matter expert for the IEEE PES Education Committee and contributed to launching the [*Artificial Intelligence for Power and Energy Systems*](https://iln.ieee.org/public/contentdetails.aspx?id=48A92EF8188E4D2E8331E1381CAF98E7) course series.
</section>

<section class="home__section" aria-labelledby="research">
  <h2 id="research">Research focus</h2>
  <ul class="home__topics">
    <li>Modeling, control, and stability of inverter-based resources</li>
    <li>Grid planning and operation informed by system dynamics</li>
    <li>AI for power system simulation, control, and optimization</li>
  </ul>
</section>

<section class="home__section" aria-labelledby="pub">
  <h2 id="pub">Selected publications</h2>
  {% include home-publications.html %}
  <a class="home__section-link" href="{{ '/publications/' | relative_url }}">All publications <span aria-hidden="true">→</span></a>
</section>

<section class="home__section" aria-labelledby="background">
  <h2 id="background">Background</h2>
  <div class="home__background">
    <details id="work">
      <summary>Professional experience</summary>
      <ul>
        <li><strong>Kansas State University</strong> · Assistant Professor (2026–present)</li>
        <li><strong>Pacific Northwest National Laboratory</strong> · Research Engineer and later Senior Research Engineer (2023–2026)</li>
        <li><strong>Argonne National Laboratory</strong> · Research Aide Technical (2022)</li>
      </ul>
    </details>
    <details id="edu">
      <summary>Education</summary>
      <ul>
        <li><strong>University of Tennessee, Knoxville</strong> · PhD in Electrical and Computer Engineering (2023)</li>
        <li><strong>Tianjin University</strong> · MS (2019) and BS (2017) in Electrical and Information Engineering</li>
      </ul>
    </details>
    <details id="service">
      <summary>Academic service</summary>
      <ul>
        <li>Chair of the <a href="https://cmte.ieee.org/pes-visc/">IEEE PES Task Force on Virtual Inertia Scheduling and Control</a></li>
        <li>Modeling Requirements and Data Collection Sub-Team Lead for the <a href="https://www.esig.energy/large-loads-task-force/">ESIG Large Loads Task Force</a></li>
        <li>Subject-matter expert for the IEEE PES Education Committee and contributor to <a href="https://iln.ieee.org/public/contentdetails.aspx?id=48A92EF8188E4D2E8331E1381CAF98E7">Artificial Intelligence for Power and Energy Systems</a></li>
        <li>Associate Editor for <em>IEEE Data Descriptions</em>, <em>Unconventional Resources</em>, and the <em>Chinese Journal of Electrical Engineering</em></li>
      </ul>
    </details>
    <details id="award" class="home__honors">
      <summary>Awards</summary>
      {% capture home_awards %}
* {: #award-ieee} **[IEEE PES Prize Paper Award](https://ieee-pes.org/news/just-announced-2026-ieee-power-energy-society-award-recipients/)** for "Virtual Inertia Scheduling (VIS) for Real-Time Economic Dispatch of IBR-Penetrated Power Systems", 2026. [Certificate](/files/certificates/PES_Prize_Paper_Award_2026.jpg)
* [Best Oral Presentation Award, North American Power Symposium (NAPS)](/talks/#2026-naps-presentation) for "[Drift-Aware False-Secure Mitigation in DNN-Assisted Virtual Inertia Scheduling (VIS) of PV-Dominated Microgrids](https://ieeexplore.ieee.org/document/11799977)", 2026. [Certificate](/files/certificates/NAPS_2026_Oral_Award_Paper_266.pdf)
* K-State ADVANCE Distinguished Lecture Series Award, 2026.
* PNNL Outstanding Performance Award for leadership of the DOE OE Energy Storage program, 2025.
* Excellent Reviewer of *IEEE Transactions on Sustainable Energy*, 2025.
* Outstanding Reviewer of *IEEE Open Access Journal of Power and Energy*, 2020 and [2025](https://ieeexplore.ieee.org/document/11355900).
* Outstanding Reviewer of *Energy Conversion and Economics*, 2025.
* {: #award-pnnl} PNNL Exceptional Contribution Award, 2024.
* UT [Volunteer of Distinction](https://provost.utk.edu/volunteer-of-distinction-winners/) honor, 2024.
* Excellent Reviewer of *Journal of Modern Power Systems and Clean Energy*, 2022, 2023, and 2025.
* UT Graduate Fellowship, 2022-2024.
      {% endcapture %}
      {{ home_awards | markdownify }}
    </details>
  </div>
</section>

<section class="home__section" aria-labelledby="connections">
  <h2 id="connections">Global collaborations</h2>
  {% include collaborator-map.html %}
</section>
