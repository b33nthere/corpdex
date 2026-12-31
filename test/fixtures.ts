/**
 * Register responses for tests. The *shape* copies each register's real API;
 * every *value* is invented. Never paste data of real companies or people here.
 *
 * Invented ids that pass the check-digit tests:
 *   CZ/SK 12345679 · PL 0000123456 · FR 123456782 · FI 1234567-1
 *   NO 123456785 · EE 12345678 · GB 01234567 · CH 123456788
 *   LT 123456786 · LV 49999999994 · IE 999999 · RO 12345674 · LEI EXAMPLE0BAKERY000006
 */

export const ares = {
  ico: "12345679",
  obchodniJmeno: "Ukázková pekárna s.r.o.",
  sidlo: {
    kodStatu: "CZ",
    nazevObce: "Vzorov",
    nazevCastiObce: "Vzorov",
    nazevUlice: "Pekařská",
    cisloDomovni: 12,
    cisloOrientacni: 3,
    cisloOrientacniPismeno: "a",
    psc: 12345,
    textovaAdresa: "Pekařská 12/3a, 12345 Vzorov",
  },
  pravniForma: "112",
  dic: "CZ12345679",
  datumVzniku: "2015-04-01",
};

export const aresSearch = {
  pocetCelkem: 2,
  ekonomickeSubjekty: [
    ares,
    { ico: "87654326", obchodniJmeno: "Ukázková pekárna Sever s.r.o.", sidlo: { nazevObce: "Horní Vzorov" }, datumZaniku: "2020-01-31" },
  ],
};

export const rpo = {
  results: [
    {
      identifiers: [{ value: "12345679", validFrom: "2010-01-01" }],
      fullNames: [
        { value: "Vzorová firma s.r.o.", validFrom: "2010-01-01", validTo: "2018-12-31" },
        { value: "Vzorová pekáreň s.r.o.", validFrom: "2019-01-01" },
      ],
      addresses: [
        {
          formatedAddress: "Vzorovo, Pekárska 5/7, 98765, Slovenská republika",
          street: "Pekárska",
          regNumber: 5,
          buildingNumber: "7",
          postalCodes: ["98765"],
          municipality: { value: "Vzorovo" },
          validFrom: "2010-01-01",
        },
      ],
      legalForms: [{ value: { value: "Spoločnosť s ručením obmedzeným" }, validFrom: "2010-01-01" }],
      establishment: "2010-01-01",
    },
  ],
};

export const krs = {
  odpis: {
    naglowekA: { numerKRS: "0000123456", dataRejestracjiWKRS: "05.03.2012" },
    dane: {
      dzial1: {
        danePodmiotu: {
          nazwa: "PRZYKŁADOWA PIEKARNIA SPÓŁKA Z OGRANICZONĄ ODPOWIEDZIALNOŚCIĄ",
          formaPrawna: "SPÓŁKA Z OGRANICZONĄ ODPOWIEDZIALNOŚCIĄ",
          identyfikatory: { nip: "1234563218", regon: "123456785" },
        },
        siedzibaIAdres: {
          adres: { ulica: "UL. PRZYKŁADOWA", nrDomu: "1", nrLokalu: "2", miejscowosc: "WZOROWO", kodPocztowy: "00-001", kraj: "POLSKA" },
          adresStronyInternetowej: "WWW.EXAMPLE.PL",
        },
      },
      dzial6: {},
    },
  },
};

export const frSearch = {
  results: [
    {
      siren: "123456782",
      nom_complet: "BOULANGERIE EXEMPLE",
      nature_juridique: "5499",
      etat_administratif: "A",
      date_creation: "2018-09-01",
      date_fermeture: null,
      tva: ["FR12123456782"],
      siege: {
        adresse: "1 RUE DE L'EXEMPLE 75000 EXEMPLEVILLE",
        numero_voie: "1",
        type_voie: "RUE",
        libelle_voie: "DE L'EXEMPLE",
        code_postal: "75000",
        libelle_commune: "EXEMPLEVILLE",
      },
    },
  ],
};

export const ytj = {
  totalResults: 1,
  companies: [
    {
      businessId: { value: "1234567-1", registrationDate: "2011-02-03" },
      names: [
        { name: "Esimerkki Leipomo Oy", type: "1" },
        { name: "Vanha Nimi Oy", type: "1", endDate: "2010-12-31" },
      ],
      companyForms: [{ type: "16", descriptions: [{ languageCode: "1", description: "Osakeyhtiö" }, { languageCode: "3", description: "Limited company" }] }],
      companySituations: [],
      registeredEntries: [{ type: "80", register: "6", descriptions: [] }],
      addresses: [
        {
          type: 1,
          street: "Esimerkkikatu",
          buildingNumber: "4",
          entrance: "B",
          apartmentNumber: "",
          postCode: "00100",
          postOffices: [
            { city: "ESIMERKKI", languageCode: "1" },
            { city: "EXEMPEL", languageCode: "2" },
          ],
        },
      ],
      website: { url: "www.example.fi" },
      status: "2",
    },
  ],
};

export const brreg = {
  organisasjonsnummer: "123456785",
  navn: "EKSEMPEL BAKERI AS",
  organisasjonsform: { kode: "AS", beskrivelse: "Aksjeselskap" },
  forretningsadresse: { adresse: ["Eksempelgata 1"], postnummer: "0001", poststed: "EKSEMPELBY", landkode: "NO" },
  stiftelsesdato: "2016-05-17",
  registrertIMvaregisteret: true,
  konkurs: false,
  underAvvikling: false,
  hjemmeside: "www.example.no",
};

export const ariregister = {
  status: "OK",
  data: [
    {
      company_id: 1,
      reg_code: 12345678,
      name: "Näidis Pagar OÜ",
      status: "R",
      legal_address: "Harju maakond, Näidislinn, Näidise tn 1",
      zip_code: "10001",
      url: "https://ariregister.rik.ee/est/company/12345678/Naidis-Pagar-OU",
    },
  ],
};

export const companiesHouse = {
  company_number: "01234567",
  company_name: "EXAMPLE BAKERY LIMITED",
  company_status: "active",
  type: "ltd",
  date_of_creation: "2019-07-08",
  registered_office_address: { address_line_1: "1 Example Street", locality: "Exampleton", postal_code: "EX1 1AA", country: "England" },
};

export const vies = {
  isValid: true,
  userError: "VALID",
  name: "Ukázková pekárna s.r.o.",
  address: "Pekařská 12/3a\n12345  VZOROV",
  vatNumber: "12345679",
};

export const anaf = {
  found: [
    {
      date_generale: {
        cui: 12345674,
        denumire: "EXEMPLU BRUTARIE SRL",
        adresa: "MUN. EXEMPLU, STR. EXEMPLULUI, NR.1",
        stare_inregistrare: "INREGISTRAT din data 01.03.2012",
        forma_juridica: "SOCIETATE COMERCIALĂ CU RĂSPUNDERE LIMITATĂ",
        data_inregistrare: "2012-03-01",
        nrRegCom: "J01/123/2012",
      },
      inregistrare_scop_Tva: { scpTVA: true },
      stare_inactiv: { statusInactivi: false, dataRadiere: "" },
      adresa_sediu_social: {
        sdenumire_Localitate: "Mun. Exemplu",
        sdenumire_Strada: "Str. Exemplului",
        snumar_Strada: "1",
        sdenumire_Judet: "EXEMPLU",
        sdetalii_Adresa: "",
        scod_Postal: "123456",
      },
    },
  ],
  notFound: [],
};

export const urLatvia = {
  success: true,
  result: {
    records: [
      {
        regcode: 49999999994,
        name: 'SIA "Paraugs Maiznīca"',
        type_text: "Sabiedrība ar ierobežotu atbildību",
        registered: "2014-09-01T00:00:00",
        terminated: null,
        closed: " ",
        address: "Paraugciems, Parauga iela 1",
        index: 1001,
      },
    ],
  },
};

export const croIreland = {
  success: true,
  result: {
    records: [
      {
        company_num: 999999,
        company_name: "EXAMPLE BAKERY LIMITED",
        company_status: "Normal ",
        company_type: "LTD - Private Company Limited by Shares",
        company_reg_date: "2015-03-02T00:00:00",
        comp_dissolved_date: null,
        company_address_1: " 1 EXAMPLE STREET",
        company_address_2: "EXAMPLETOWN",
        company_address_3: null,
        company_address_4: "CO.  EXAMPLE",
        eircode: "X99X9X9",
      },
    ],
    total: 1,
  },
};

export const jarLithuania = {
  _data: [
    {
      ja_kodas: 123456786,
      ja_pavadinimas: "UAB Pavyzdinė kepykla",
      pilnas_adresas: null,
      reg_data: "2011-05-10",
      isreg_data: null,
      forma: { pavadinimas: "Uždaroji akcinė bendrovė" },
      statusas: { pavadinimas: "Teisinis statusas neįregistruotas" },
    },
  ],
};

/** Swiss UID register SOAP answer (eCH-0108), trimmed. */
export const uidSwitzerland = `<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><GetByUIDResponse xmlns="http://www.uid.admin.ch/xmlns/uid-wse"><GetByUIDResult><organisationType><organisation xmlns="http://www.ech.ch/xmlns/eCH-0108/5"><organisationIdentification xmlns="http://www.ech.ch/xmlns/eCH-0098/5"><uid xmlns="http://www.ech.ch/xmlns/eCH-0097/5"><uidOrganisationIdCategorie>CHE</uidOrganisationIdCategorie><uidOrganisationId>123456788</uidOrganisationId></uid><OtherOrganisationId xmlns="http://www.ech.ch/xmlns/eCH-0097/5"><organisationIdCategory>CH.HR</organisationIdCategory><organisationId>CH00000000000</organisationId></OtherOrganisationId><organisationName xmlns="http://www.ech.ch/xmlns/eCH-0097/5">Beispiel Bäckerei &amp; Co. AG</organisationName><legalForm xmlns="http://www.ech.ch/xmlns/eCH-0097/5">0106</legalForm></organisationIdentification><address xmlns="http://www.ech.ch/xmlns/eCH-0098/5"><addressCategory>LEGAL</addressCategory><street>Beispielweg</street><houseNumber>1</houseNumber><town>Musterhausen</town><swissZipCode>9999</swissZipCode><countryIdISO2>CH</countryIdISO2></address></organisation><uidregInformation xmlns="http://www.ech.ch/xmlns/eCH-0108/5"><uidregStatusEnterpriseDetail>3</uidregStatusEnterpriseDetail></uidregInformation></organisationType></GetByUIDResult></GetByUIDResponse></s:Body></s:Envelope>`;

export const uidNotFound = `<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><GetByUIDResponse xmlns="http://www.uid.admin.ch/xmlns/uid-wse"><GetByUIDResult/></GetByUIDResponse></s:Body></s:Envelope>`;

export const gleif = {
  data: {
    type: "lei-records",
    id: "EXAMPLE0BAKERY000006",
    attributes: {
      lei: "EXAMPLE0BAKERY000006",
      entity: {
        legalName: { name: "Example Bakery Holding AS" },
        legalAddress: { addressLines: ["Eksempelgata 1"], city: "Eksempelby", postalCode: "0001", country: "NO" },
        registeredAs: "123456785",
        jurisdiction: "NO",
        legalForm: { id: "YI42", other: null },
        status: "ACTIVE",
      },
      registration: { status: "ISSUED" },
    },
  },
};
