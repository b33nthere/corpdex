/**
 * Register responses for tests. The *shape* copies each register's real API;
 * every *value* is invented. Never paste data of real companies or people here.
 *
 * Invented ids that pass the check-digit tests:
 *   CZ/SK 12345679 · PL 0000123456 · FR 123456782 · FI 1234567-1
 *   NO 123456785 · EE 12345678 · GB 01234567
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
