    const rawCompanyName =
      typeof body.company_name === "string"
        ? body.company_name.trim()
        : typeof body.nome === "string"
          ? body.nome.trim()
          : "";
    const email = typeof body.email === "string" ? body.email.trim() : "";
    const decisionMaker =
      typeof body.decision_maker === "string" ? body.decision_maker.trim() : "";
    const website = typeof body.website === "string" ? body.website.trim() : "";
    const status =
      typeof body.status === "string" && body.status.trim()
        ? body.status.trim()
        : "new";
    const origem =
      typeof body.origem === "string" && body.origem.trim()
        ? body.origem.trim()
        : "secure-endpoint";
    const notes =
      typeof body.notes === "string" && body.notes.trim()
        ? body.notes.trim()
        : `origem:${origem}`;

    if (!rawCompanyName || !email) {
      return NextResponse.json(
        { error: "Campos 'company_name' (ou 'nome') e 'email' são obrigatórios." },
        { status: 400 }
      );
    }

    const payload: Record<string, string> = {
      company_name: rawCompanyName,
      email,
      status,
      notes,
    };
    if (decisionMaker) payload.decision_maker = decisionMaker;
    if (website) payload.website = website;
