/**
 * Kinds of work agencies buy, one to a line:
 *   name = other words offices use for the same thing | words that only count on a company's own site | usual industry codes
 * The first part drives the search, so everything in it has to mean the same work. The second part is looser.
 */
const LINES = `
help desk = service desk, helpdesk, it support | desktop support, end user support, technical support, tier 1, managed it, it services, managed service provider | 541513 541519
cybersecurity = cyber security, information security, information assurance | penetration testing, vulnerability assessment, zero trust, security operations center, risk management framework, cmmc, incident response | 541512 541519
software development = application development, agile development, devsecops | custom software, web development, mobile app development, devops, software engineering, web application, app development | 541511 541512
cloud services = cloud migration, cloud hosting, cloud computing | aws, azure, cloud solution, cloud infrastructure, cloud engineering, fedramp | 518210 541512
data analytics = data analysis, data science, business intelligence | machine learning, artificial intelligence, big data, data visualization, predictive analytics, data engineering | 541511 541512 541715
network support = network administration, network engineering, network operations | network infrastructure, lan wan, network design, noc, network security, wireless network | 541512 541513
systems engineering = system engineering | systems integration, system integration, enterprise architecture, model based systems engineering | 541330 541512
data center = datacenter | server virtualization, colocation, data storage | 518210 541513
website = web site, web design | website design, web development, website development, user experience, section 508 | 541511 541512
geospatial = gis, mapping services, remote sensing | geographic information system, lidar, photogrammetry, cartography | 541370 541360
telecommunications = telecom, unified communications, voip | phone system, telephony, fiber optic, radio communications, satellite communications | 517111 517810 541512
structured cabling = cabling, fiber optic cable, network cabling | low voltage, voice and data cabling, inside plant, outside plant | 238210
audio visual = audiovisual, av system, video teleconferencing | conference room technology, digital signage, av integration | 238210 334310 512110
access control = intrusion detection, cctv, video surveillance | security system, electronic security, security camera, physical security system | 561621 238210
laptop = notebook computer, laptops | computer hardware, it hardware, value added reseller, workstation | 423430 334111 541519
software license = software maintenance, software subscription, software renewal | software reseller, software licensing | 513210 423430 541519
program management = project management, pmo | program support, project control, acquisition support, earned value, program office support | 541611 541618
management consulting = business process, organizational development, change management | strategic planning, process improvement, management consultant, business consulting, organizational change, lean six sigma | 541611 541618
administrative support = clerical, office support, administrative services | office administration, data entry, receptionist, administrative staffing, front desk | 561110 561320
staffing = temporary staff, personnel services, staff augmentation | recruiting, recruitment, temporary staffing, direct hire, talent acquisition, workforce solution | 561320 561311
medical staffing = nurse staffing, nursing services, physician services | healthcare staffing, registered nurse, locum tenens, travel nurse, allied health | 621399 561320 621111
training = instruction, instructor | training development, curriculum development, instructional design, e learning, workforce training, leadership development, classroom training | 611430 611710
financial management = accounting services, bookkeeping | budget analysis, financial reporting, accounting, cfo services, payroll | 541219 541211 541611
audit = auditing, audit readiness | financial audit, internal control, forensic accounting | 541211 541219
marketing = advertising, public relations, outreach services | branding, media buying, strategic communications, public affairs, social media management, digital marketing, creative services, communications strategy | 541810 541820 541613
graphic design = graphics services | visual design, illustration, desktop publishing, infographic | 541430
video production = videography, multimedia | animation, film production, photography, live streaming, broadcast | 512110 541921
event planning = conference support, meeting support, event support | event management, conference planning, meeting planning, conference management | 561920
printing = print services, printing services | large format printing, screen printing, offset printing, bindery | 323111 323113
promotional products = promotional items | branded merchandise, trophies, awards and plaques, swag, corporate gifts, embroidery | 541890 459999
translation = interpreter, interpretation services, linguist | language services, sign language, interpreting, localization, foreign language | 541930
transcription = court reporting | captioning, stenographic, deposition, hearing transcript | 561410 561492
records management = document management, digitization | document scanning, document imaging, records storage, document conversion, foia | 541513 561410 493190
investigation = background investigation, investigative services | private investigation, due diligence, polygraph | 561611
legal services = legal support, litigation support | paralegal, law firm, attorney, ediscovery | 541110 541199
survey research = customer survey, opinion survey | market research, opinion polling, focus group, program evaluation | 541910 541720
security guard = guard services, protective security, armed guard, security officer | unarmed guard, security patrol, protective services, uniformed security, armed security, executive protection | 561612
janitorial = custodial, housekeeping, cleaning services | commercial cleaning, office cleaning, floor care, carpet cleaning, day porter, janitorial supplies, disinfection | 561720
window cleaning = window washing | pressure washing, power washing, exterior cleaning, duct cleaning | 561790
landscaping = grounds maintenance, groundskeeping, mowing, grounds keeping | lawn care, lawn maintenance, irrigation, turf, landscape maintenance, landscape design | 561730
tree removal = tree service, tree trimming, hazard tree | arborist, stump grinding, forestry mulching, tree care, brush clearing, vegetation management | 561730 115310
pest control = extermination, pest management | termite, rodent control, wildlife control | 561710
snow removal = snow and ice, snow plowing | snow plow, de icing | 561730 488490
trash = refuse, solid waste, waste removal | garbage, recycling, dumpster, waste management, junk removal, roll off | 562111
hazardous waste = hazardous material, hazmat | hazardous waste disposal, medical waste, regulated waste, spill response, emergency spill | 562211 562112 562910
portable toilet = chemical toilet, septic | porta potty, septic pumping, restroom trailer, grease trap | 562991
facility maintenance = facilities maintenance, building maintenance, facility operations | facilities management, facility management, facilities operation, base operations, property maintenance, handyman, operations and maintenance, preventive maintenance | 561210
fire alarm = fire suppression, fire protection, fire sprinkler | fire extinguisher, sprinkler system, fire safety, life safety | 238210 238220 561621
elevator = vertical transportation | escalator, elevator maintenance | 238290
hvac = air conditioning, chiller, heating and cooling | boiler, ductwork, refrigeration, heating ventilation, mechanical contractor, mechanical contracting, building automation | 238220
plumbing = plumber | drain cleaning, pipefitting, backflow, water heater, sewer repair | 238220
electrical = electrician | electrical contractor, electrical contracting, lighting installation, power distribution, switchgear | 238210
generator = generators, backup power | uninterruptible power, emergency power, standby power | 335312 811310 238210
solar = photovoltaic | renewable energy, energy storage, battery storage, wind energy | 221114 238220 238210
energy audit = energy efficiency, energy conservation | energy management, commissioning, leed, energy savings performance | 541330 541690
roofing = roof replacement, roof repair, reroof | roofing contractor, metal roof, waterproofing, flat roof | 238160
painting = repainting, paint and | painting contractor, coatings, sandblasting, wall covering, interior painting | 238320
flooring = carpet, floor covering, floor replacement | tile, carpet installation, epoxy floor, hardwood floor, vinyl flooring | 238330 238340
concrete = sidewalk repair, concrete repair | masonry, flatwork, rebar, concrete cutting | 238110 238140
paving = asphalt, road repair, pavement | sealcoating, parking lot, striping, chip seal, road construction | 237310
fence = fencing | chain link, security fence, perimeter fence, bollard | 238990
demolition = abatement | asbestos abatement, lead abatement, mold remediation, asbestos removal, interior demolition, deconstruction | 238910 562910
excavation = earthwork, grading | site preparation, site work, trenching, dirt work, hauling, land clearing | 238910
drywall = ceiling tile | insulation, acoustical ceiling, plaster, interior finishing | 238310 238130
door replacement = doors and windows, window replacement, overhead door | door installation, door hardware, window installation, glazing, locksmith | 238350 238150 238290
building construction = design build, building renovation, renovate | general contractor, general contracting, commercial construction, general construction, new construction, remodeling, renovation, construction company, job order contracting | 236220
construction management = construction inspection | construction manager, cost estimating, construction oversight, owner representative | 236220 541330
utility construction = water line, sewer line, water main | underground utilities, storm drain, wastewater, lift station, water treatment | 237110
dredging = shoreline, levee | marine construction, erosion control, bank stabilization, pile driving, dock construction | 237990
bridge = culvert | bridge repair, bridge construction, guardrail | 237310
steel fabrication = metal fabrication, structural steel | welding, sheet metal, custom fabrication, metalwork | 332312 238120 332322
machining = machined parts, machine shop | cnc machining, precision machining, milling and turning, tool and die, contract manufacturing | 332710
architect = architectural services, architect engineer | architecture firm, interior design, space planning, building design, historic preservation | 541310 541330
civil engineering = structural engineering, mechanical engineering, engineering services | electrical engineering, geotechnical, engineering firm, mep engineering, engineering design | 541330
land surveying = cadastral, boundary survey, topographic survey | hydrographic survey, land survey, surveyor | 541370
environmental services = environmental remediation, environmental assessment, environmental consulting | remediation, nepa, soil sampling, groundwater, environmental compliance, site assessment, wetland, natural resource management | 562910 541620
laboratory testing = laboratory services, lab testing | analytical laboratory, materials testing, sample analysis, drug testing, water testing, calibration | 541380 621511
archaeological = cultural resource, archaeology | historic property, section 106, archaeologist | 541720 541690
research and development = r&d, broad agency announcement | sbir, sttr, scientific research, prototype development, applied research | 541715
drone = unmanned aircraft, uas, unmanned aerial | uav, aerial survey, aerial imaging, counter uas | 336411 541370 541922
logistics = supply chain, warehousing | warehouse, inventory management, freight forwarding, third party logistics, kitting, transportation management | 541614 493110
freight = trucking, transportation services, hauling | long haul, freight broker, flatbed, ltl, courier, delivery services, last mile | 484121 484110 492110
moving services = relocation services, household goods, office move | furniture moving, movers, office relocation, packing and moving | 484210
shuttle = bus services, charter bus, passenger transportation | limousine, motorcoach, medical transportation, non emergency medical, ambulance | 485999 485510 485113
vehicle maintenance = vehicle repair, automotive repair, fleet maintenance | auto repair, diesel repair, oil change, towing, body shop, tire | 811111 811198
aircraft maintenance = aviation maintenance, aircraft repair, avionics | mro, aircraft parts, aerospace parts, aviation services, aerostructure | 488190 336413
ship repair = dry dock, vessel repair, drydock | marine repair, shipyard, boat repair, hull | 336611 488390
equipment rental = crane rental, heavy equipment, equipment lease | equipment leasing, forklift, construction equipment rental, scaffolding | 532412 532490
furniture = furnishings, office furniture, casework | modular furniture, cubicle, systems furniture, mattress, ffe | 337214 423210 337127
uniforms = clothing, apparel, garment | tactical gear, protective clothing, footwear, body armor, embroidery, personal protective equipment | 315250 315990 424350
office supplies = toner, paper supplies | janitorial supplies, office products, breakroom supplies | 424120 459410
industrial supplies = mro supplies, hardware supplies, tools | fasteners, industrial supply, safety supplies, hand tools, power tools | 423840 423710
medical equipment = medical supplies, hospital equipment | medical device, surgical, durable medical equipment, ultrasound, biomedical, wheelchair, sterilization | 339112 339113 423450
dental = dentist, dental supplies | dental laboratory, orthodontic, dental hygienist | 621210 339114
laboratory equipment = scientific instrument, spectrometer, microscope | lab supplies, lab equipment, analytical instrument, chromatography | 334516 423490
mental health = behavioral health, counseling | psychological services, substance abuse, psychologist, social work, therapist, employee assistance | 621330 624190 621420
physical therapy = occupational therapy, speech therapy | rehabilitation services, chiropractic, massage therapy | 621340
home health = hospice, home care | adult day care, assisted living, homemaker, respite care | 621610
occupational health = industrial hygiene, safety and health, medical exam | occupational safety, osha training, safety consulting, ergonomics, drug screening | 541690 621999
child care = childcare, child development | early childhood, preschool, youth services, after school | 624410
food service = dining facility, meals, catering | cafeteria, cook, mess attendant, food truck, vending, concession | 722310 722320
food products = fresh produce, dairy, subsistence, groceries | meat, bakery, bread, beverages, bottled water, food distribution | 424410 424480 311999
lodging = hotel, hotel rooms | accommodations, motel, retreat center, conference center | 721110
laundry = linen, dry cleaning | textile rental, laundry services, uniform rental | 812320 812331
fuel = diesel, propane, gasoline | heating oil, natural gas, fuel delivery, lubricants | 424710 457210 424720
ammunition = firearms, small arms, weapons | gunsmith, munitions, ordnance, less lethal | 332992 332994
simulation = simulator, modeling and simulation | virtual reality, augmented reality, serious games, wargaming | 541511 333310 541715
intelligence analysis = intelligence support, all source | counterintelligence, osint, open source intelligence, threat analysis | 541690 541611 541990
emergency management = disaster response, emergency preparedness | disaster recovery, debris removal, disaster relief, continuity of operations, crisis management, exercise planning | 541690 562119 541611
veterinary = animal health, animal care | kennel, working dog, canine, livestock, laboratory animal | 541940 812910
signs = signage | sign fabrication, sign installation, wayfinding, banner, vehicle wrap | 339950 541890
batteries = battery | lithium ion, battery pack, power supply | 335910
pumps = pump repair, pump replacement | centrifugal pump, valve, hydraulic, compressor, pump station | 333914 333912 332911
electronics = circuit card, circuit board, electronic components | pcb assembly, cable assembly, wire harness, semiconductor | 334418 334419 334412
`;

export interface Work {
  name: string;
  /** Every spelling that means this work, with the name first. */
  same: string[];
  signs: string[];
  codes: string[];
}
const split = (s: string, by: string | RegExp = ",") => s.split(by).map((x) => x.trim()).filter(Boolean);
export const WORK_KINDS: Work[] = split(LINES, "\n").map((line) => {
  const [first, signs = "", codes = ""] = line.split("|");
  const [name, same = ""] = first.split("=");
  return { name: name.trim(), same: [name.trim(), ...split(same)], signs: split(signs), codes: split(codes, " ") };
});
const BY_NAME = new Map(WORK_KINDS.flatMap((w) => w.same.map((s) => [s, w] as const)));
export const workKind = (offer: string): Work | undefined => BY_NAME.get(offer.trim().toLowerCase());
const goods = (code: string) => /^(?:3[123]|42)/.test(code);
/** "Electrical" on an electrician's list is not an electrical brush. Work that is a service or construction doesn't match an order for parts. */
export function sameSort(offer: string, naics: string): boolean {
  const k = workKind(offer);
  return !k || !goods(naics) || k.codes.some(goods);
}
