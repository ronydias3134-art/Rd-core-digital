      if (approved) {
        const recorded: LeadRecord = data.savedItem
          ? {
              id: data.savedItem.id,
              company_name: data.savedItem.company_name,
              decision_maker: data.savedItem.decision_maker ?? null,
              email: data.savedItem.email,
              website: data.savedItem.website ?? null,
              status: normalizeStatus(data.savedItem.status),
              notes: data.savedItem.notes ?? null,
            }
          : {
              company_name: cleanCompany,
              decision_maker: decisionMaker.trim() || null,
              email: cleanEmail,
              website: website.trim() || null,
              status,
              notes: notes.trim() || null,
            };
        setSavedLeads((prev) => [recorded, ...prev]);
        setFeedbackSuccess(
          `Aprovado (Sim): "${recorded.company_name}" gravado. Próxima empresa carregada.`
        );
      }
