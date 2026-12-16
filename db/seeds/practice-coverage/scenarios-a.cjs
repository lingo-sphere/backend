'use strict';
// Original fictional cases. Fields: existing context code | issue | next action.
// Cases teach English communication, not professional or medical advice.
module.exports = `
AB_TESTING_FUNNELS|the new signup page gets more visits but fewer completed forms|compare completion rates rather than visitor totals
ACADEMIC_ADVISING_PLAN|two required classes run at the same time|ask an adviser which alternative satisfies the degree requirements
ACADEMIC_RESEARCH_METHODS|a survey includes only volunteers from one class|explain how the narrow sample limits the conclusions
ACCOUNTS_PAYABLE_AR|a supplier has sent an invoice for an already paid order|match the invoice number against the payment record
ACOUSTIC_LIGHTING_DESIGN|people near the back cannot hear a presentation clearly|test sound levels from several seats before changing the speakers
AEROSPACE_PROPULSION|two engine trials used different test conditions|repeat the comparison under the same conditions
AFFORDABLE_HOUSING_PLAN|a housing proposal excludes transport costs from its budget|include travel expenses when comparing affordability
AGENT_DESK|a buyer asks whether the advertised room measurements are exact|check the floor plan before confirming the dimensions
AGING_DEMOGRAPHICS_SOCIETY|an older resident cannot reach the community centre by bus|ask residents which transport changes would improve access
AGRI_LOANS_INSURANCE|a farmer cannot find the documents requested for an insurance discussion|ask the office for a written checklist of required records
AGTECH_YIELD_SENSORS|a crop sensor reports a sudden jump that nearby sensors do not show|check the sensor before changing the harvest forecast
AIRCRAFT_MAINTENANCE_MRO|a maintenance entry has no signature confirming completion|ask the authorised maintenance team to resolve the missing record
AIRLINE_DELAY_HANDLING|a delayed arrival leaves passengers unable to catch their connection|ask the airline desk about available rebooking options
AIRPORT_GROUND_HANDLING|a baggage vehicle is blocking a marked service route|notify the ground coordinator and use the designated waiting area
AIR_CARGO_OPERATIONS|the package count differs from the air cargo manifest|reconcile the count before confirming receipt
AI_COPYRIGHT_LAW|a project team cannot identify the source of its training images|record the sources and request a licensing review
AI_DIGITAL_REGULATION|a policy summary confuses a proposal with an adopted rule|label the proposal accurately and separate it from current requirements
AI_MACHINE_LEARNING|a classifier performs well on examples it has already seen|evaluate it on a separate held-out dataset
AI_SAFETY_RED_TEAMING|an evaluation team finds that polite wording bypasses a refusal|document the failure and add a repeatable regression case
ALLERGY_DERMATOLOGY|a visitor has forgotten the name of a previously used skin product|bring the packaging or a photograph to the appointment
AML_KYC_COMPLIANCE|an onboarding file contains two different spellings of a customer name|ask the compliance team to reconcile the documents
ANCIENT_TREES_REDWOODS|visitors are walking over exposed roots near an old tree|follow the marked boardwalk to protect the root area
ANIMAL_ADAPTATIONS_CAMOUFLAGE|students mistake an insect for a dry leaf|compare its outline and colour with the surrounding leaves
ANIMATION_VFX_PIPELINES|an animator receives a model after the lighting review has started|agree on a version handover before the next review
ANNUAL_HEALTH_CHECKUP|a patient is unsure whether an old appointment letter is still valid|confirm the appointment details with the clinic
ANTITRUST_COMPETITION|a presentation calls all large firms monopolies|distinguish company size from evidence about market competition
APARTMENT|water is dripping from the ceiling above a tenant's doorway|report the leak with its location to the building manager
API_DESIGN_GRAPHQL|a client needs only a title but receives a large nested response|agree on the fields required for that use case
APOLOGIZING_MAKING_UP|a friend was left waiting because a message was not sent|acknowledge the missed message and offer a specific way to make amends
APP_UPDATES_SECURITY|an update request arrives through an unexpected text message|open the official app store directly to check for updates
AQUACULTURE_FISHERIES|a fish farm log records feeding times inconsistently|use a shared log format before comparing daily observations
ARBITRATION_MEDIATION|two teams disagree about the scope of a delivery promise|write down the disputed points before the mediation meeting
ARCADE_BOWLING_NIGHTS|a bowling reservation covers fewer people than the group expected|ask the venue whether an additional lane is available
ARCHIVE_ROOM|a researcher finds a folder without a shelf reference|ask the archivist before moving it to another shelf
ARRIVAL_HALL|a visitor cannot find the person collecting them from the airport|agree on a clearly named meeting point in the arrival hall
ARTISAN_BAKERY_ORDERS|a cake order lists a collection date but no serving size|confirm the number of guests before approving the order
ARTS_CRAFTS_DIY|a craft group has enough brushes but too little paper|check the materials list before beginning the activity
ART_GALLERY|visitors cannot tell which description belongs to a painting|match each wall label to its artwork number
AR_VR_SPATIAL_COMP|a virtual object appears too close to a real doorway|move the interaction area away from the physical obstacle
ASKING_GIVING_DIRECTIONS|a visitor confuses the second turning with the second traffic light|repeat the route using clear landmarks
ASKING_OFFERING_FAVORS|a neighbour asks for help during a time already reserved for study|offer a different time and explain the limit politely
ASKING_SIZES_FITTING|a shirt fits at the shoulders but feels tight at the sleeves|ask to try a different cut before choosing a larger size
ASSEMBLY_LINE|a component arrives at a work station without its batch label|ask the supervisor to identify the batch before it is used
ASTROPHYSICS_TELESCOPES|clouds prevent students from observing the planned target|use archived images and record why the live observation was postponed
ASYNC_DOCS_CULTURE|a decision made in chat is missing from the project document|write a brief decision note with its reasoning
ATC_FLIGHT_RADIO|a trainee cannot understand a phrase in a recorded radio lesson|ask the instructor to replay and explain the phrase
ATM_AREA|a queue blocks the entrance beside the cash machines|leave a clear route for people entering and leaving
ATM_MACHINE|a cash machine shows an error after a withdrawal request|note the message and contact the bank through its official channel
AUTHOR_BOOK_SIGNINGS|a bookshop announces a signing but omits the ticket limit|ask whether each visitor needs a separate reservation
AUTOMOTIVE_ASSEMBLY|two similar components have been placed in the same parts bin|separate the labelled parts before the next assembly shift
AUTO_HOME_INSURANCE|a customer compares quotations that cover different risks|compare the coverage details as well as the price
AUTO_REPAIR|a driver describes a noise but cannot say when it occurs|explain whether the noise happens during braking or acceleration
AVIATION_WEATHER_BRIEF|a trainee uses a weather chart without checking its issue time|confirm the chart time with the instructor before discussing it
B2B_SALES_CUSTOMER_SUCCESS|a customer bought a tool but has not activated its main feature|offer an onboarding session focused on the customer's intended task
BAGGAGE_CLAIM|a traveller's suitcase does not arrive with the other luggage|report the missing bag using the baggage receipt
BAKERY|the final loaf on display has no ingredient label|ask the baker for ingredient information before buying it
BALCONY_HERB_GARDEN|herb pots dry out faster beside a sunny balcony wall|compare moisture levels before changing the watering routine
BANK_CARD_SERVICE|a replacement card was sent to an outdated address|confirm the delivery address with the bank
BANK_LOBBY|a customer joins a queue for the wrong service|ask the lobby assistant which queue handles the request
BANK_OFFICE|a visitor arrives for a meeting without the requested paperwork|ask which documents are essential for rescheduling the discussion
BANK_TELLER|a deposit slip shows an amount different from the cash counted|check the amount together before signing the receipt
BANQUET_CATERING_EVENTS|the guest count rises after the catering deadline|ask the catering coordinator what changes remain possible
BARGAINING_LOCAL_MARKETS|a market stall gives a lower price only for a larger quantity|confirm the total quantity and final price before agreeing
BARN|visitors leave a barn gate open after a tour|close the gate as instructed by the farm guide
BASKETBALL_COURT|two groups have reserved the same basketball court|compare the booking confirmations with the recreation desk
BEACH|a beach clean-up team has no plan for collecting filled bags|agree on a collection point before volunteers spread out
BEAUTY_SALON|a customer expected a short appointment but booked a longer service|confirm the service and estimated duration before starting
BEDROOM_DESK|a student's desk light reflects directly onto the screen|move the lamp to reduce the glare
BED_AREA|a guest finds that a reading light beside the bed does not work|report the faulty light to the host
BEHAVIORAL_ECOLOGY|students see different animal activity at different times of day|record the observation times before comparing behaviours
BEHAVIORAL_ECONOMICS|a survey response changes when the same choice is worded differently|compare both wordings and discuss the framing effect
BEHAVIORAL_STAR_INT|an interview answer lists duties but gives no concrete result|describe one situation and explain the action and outcome
BESPOKE_CUSTOM_ORDERS|a customer approves a custom item without checking its measurements|confirm the dimensions before production starts
BEVERAGE_BARISTA_CRAFT|two trainees produce different drinks from the same order|compare the order instructions and preparation steps
BEVERAGE_BOTTLING_PLANT|a bottle label does not match the production batch|hold the affected batch for a quality review
BIKE_COMMUTE_SAFETY|a new cycle route ends before a busy junction|plan a continuous route using the local cycling map
BIM_3D_COORDINATION|a ventilation duct overlaps a structural beam in the model|flag the clash for the design coordination meeting
BIODIVERSITY_CONSERVATION|a park survey counts only the most visible species|include a wider range of habitats in the survey plan
BIOMIMICRY_INNOVATION|a design team copies a leaf shape without defining its purpose|explain which natural function the design is intended to imitate
BIOTECH_LIFE_SCIENCES|a laboratory report omits the control sample results|add the controls before interpreting the experiment
BIRDS_MIGRATION_ORNITHOLOGY|bird counts increase after observers move to a different site|separate changes in the observation site from changes in bird numbers
BLOCKCHAIN_WEB3_DEV|a demonstration wallet is being confused with a real payment account|label the exercise clearly as a test environment
BLOOD_DONATION_DRIVES|volunteers advertise a donation event without appointment information|ask the organiser for the booking instructions
BOARDING_GATE|the gate number on a boarding pass differs from the departure display|confirm the current gate with airline staff
BOARD_VIDEO_GAMING|a gaming group has not agreed whether beginners may join|explain the rules and welcome new players before the session
BOOKING_DOCTOR_VISIT|a caller needs an appointment but does not know the clinic hours|ask reception about available times and booking requirements
BOOKSHELF|a borrowed book has been returned to the wrong shelf|use the catalogue reference to find its correct location
BOOKS_PODCASTS_SHARING|a friend wants a recommendation without story spoilers|describe the topic and style without revealing the ending
BOTANICAL_GARDEN|a plant label has faded and visitors cannot read its name|tell garden staff which label needs replacing
BOX_OFFICE|a visitor wants to exchange a ticket for a different performance|ask the box office about the exchange conditions
BRAND_POSITIONING_STORY|a brand description promises low prices and exclusive luxury without explanation|clarify which audience and benefit the message should emphasise
BREACH_NOTIFICATION_LAW|a draft incident notice includes claims that have not been verified|separate confirmed facts from points still under investigation
BREAK_ROOM|food containers fill the shared refrigerator with no names or dates|agree on a labelling routine with the team
BRIDGE_CONSTRUCTION|residents cannot tell when a footpath beside the works is closed|publish a clear pedestrian diversion notice
BRIDGE_HIGHWAY_CIVIL|a design review compares drawings with different revision numbers|use the approved drawing set for the discussion
BROADCAST_ANCHOR_SKILLS|a live presenter receives a correction during an interview|state the correction clearly without repeating the error as fact
BUFFET_AREA|a buffet dish has lost its ingredient card|ask staff to restore the label before guests serve themselves
BUILDING_SITE|a visitor arrives without knowing the site meeting point|ask the site office for visitor instructions
BUSINESS_CASE_ANALYSIS|a business case lists benefits but excludes operating costs|add the recurring costs before comparing the options
BUSINESS_CRISIS_MGMT|staff hear conflicting messages about a service interruption|issue one update that distinguishes confirmed facts from open questions
BUSINESS_STRATEGY_STARTUP|a new venture proposes three different customer groups at once|choose one initial customer problem to test
BUS_STOP|a temporary bus stop has no route number on its sign|check the transport operator's notice before waiting there
BUYING_GIFT_WRAPPING|a shop wraps a gift before removing the price label|ask whether the label can be removed before wrapping is finished
BUYING_MEDICINE_PHARMACY|a customer cannot remember which product a clinician mentioned|ask the pharmacist to check the written instructions
BUYING_PERSONAL_DEVICES|two laptops have similar prices but different battery ratings|compare the features against the intended daily use
CABIN_CREW_SAFETY|a passenger misses part of the recorded safety demonstration|ask a crew member for clarification
CAD_BLUEPRINT_REVIEW|a printout uses a different scale from the original drawing|confirm the scale before discussing measurements
CAFE_SEATING_AREA|a group moves chairs and blocks an accessible route|arrange the chairs so the route remains clear
CALLING_PARENTS_RELATIVES|relatives in different time zones keep missing each other's calls|agree on a regular time using both local time zones
CALL_CENTER_DESK|an agent's call notes omit the customer's main request|summarise the request and confirm the next step
CAPEX_OPEX_BUDGETING|a budget combines purchase costs with monthly running costs|show the one-time and recurring expenses separately
CARBON_FOOTPRINT_AUDIT|an emissions report compares totals from different reporting periods|align the periods and document the reporting boundary
CARDIO_AREA|a gym visitor does not know how to reserve a treadmill|ask reception about the equipment booking system
CAREER_PIVOT_PLANNING|an applicant lists new courses without connecting them to the target role|explain how one project demonstrates a relevant skill
CARGO_LOADING|the loading list includes a package that staff cannot locate|check the package reference before closing the shipment record
CARGO_SHIP|a visitor assumes a cargo vessel uses the passenger terminal|confirm the authorised meeting location with the port contact
CARTOGRAPHY_TIMEZONES|a meeting invitation uses a city name without a time-zone offset|include an unambiguous date and time-zone reference
CAR_INTERIOR_CLEANUP|important parking receipts are mixed with rubbish in the car|sort the documents before discarding loose papers
CAR_RENTAL|a rental confirmation does not specify the collection location|confirm the branch address before travelling there
CATCHING_UP_FRIENDS|two friends have little time to discuss several years of news|start with a recent event and ask an open follow-up question
CATERING_ALLERGY_PREP|a group order lists dietary needs without identifying the dishes|ask the caterer to match each labelled meal to the request
CBDC_PAYMENT_SYSTEMS|a classroom debate confuses digital bank balances with a proposed central bank system|define the terms before comparing the payment models
CDN_ANYCAST_EDGE|a content test measures only the server nearest the office|test from multiple locations before judging regional performance
CELEBRATING_MILESTONES|a surprise celebration conflicts with the guest's existing plans|check availability discreetly before confirming the event
CENTRAL_BANK_INFLATION|students infer a long-term trend from one monthly price report|compare several periods and explain the limits of the evidence
CHANGE_MANAGEMENT_ORG|a process change is announced without explaining its effect on staff|show what will change in a typical working day
CHANNEL_PARTNERSHIPS|two partners both assume the other will support new customers|agree on support responsibilities in writing
CHECKOUT_COUNTER|a receipt charges for an item twice|show the receipt and ask the cashier to check the entries
CHECK_IN_COUNTER|a traveller joins a desk for a different airline|check the airline name before entering the queue
CHEF_TASTING_MENU|a tasting menu includes an ingredient a guest wishes to avoid|ask about substitutions before confirming the reservation
CHEMISTRY_LAB_SAFETY|a student finds a container without an identification label|inform the instructor and leave the container untouched
CHILDRENS_PLAYGROUND|a community event places tables across a playground entrance|move the tables so carers can see and use the entrance
CHILD_DEVELOPMENT_PSYCH|a student generalises from observing one child on one afternoon|describe the observation without claiming it represents all children
CINEMA_HALL|a viewer's assigned seat is occupied|ask an usher to check both tickets
CINEMA_LOBBY|a film screening has moved to a different auditorium|check the updated auditorium number with staff
CIRCULAR_ECONOMY_WASTE|a reuse scheme measures collected items but not items actually reused|track the final use of the collected materials
CITIZEN_SCIENCE_PROJECTS|volunteers record wildlife sightings in different formats|agree on the date and location fields before collecting more observations
CITY_FOUNTAIN|maintenance barriers hide the usual meeting point near the fountain|choose a visible alternative meeting point
CITY_STATUE|a walking-tour map points to the wrong side of a square|describe the statue's position using nearby landmarks
CITY_STREET|a delivery notice names a street but omits the building number|confirm the full address before dispatch
CIVIC_ENGAGEMENT_VOTE|residents want to comment on a proposal but cannot find the consultation dates|ask the council for the published consultation schedule
CLASSROOM_BOARD|students cannot read the smallest writing at the back|rewrite the key instructions in larger letters
CLEANTECH_RENEWABLE_ENERGY|an energy proposal reports peak output as if it were constant output|distinguish maximum capacity from expected generation
CLICK_AND_COLLECT_BOPIS|an order confirmation arrives before the item is ready for collection|wait for the collection-ready message from the shop
CLIMATE_ICE_CORES|a science display presents a proxy estimate as a direct thermometer reading|explain how the evidence is used to infer past conditions
CLIMATE_RESILIENCE_PLAN|a flood plan lists equipment but no arrangements for reaching residents|add a communication plan for warnings and updates
CLIMATE_ZONES_MONSOONS|a travel presentation treats a seasonal pattern as a daily forecast|distinguish the climate pattern from conditions on a specific day
CLINICAL_TRIALS_RESEARCH|a research summary omits how participants were assigned to groups|describe the study design before comparing the outcomes
CLINIC_RECEPTION|two patients have similar names on the appointment list|ask reception to verify the booking details privately
CLOSET_AREA|clothes set aside for donation are mixed with current work clothes|label the donation bags before moving them
CLOTHING_STORE|a sale sign applies to one rack rather than the whole shop|ask which items qualify for the advertised discount
CLOUDY_WEATHER|an outdoor club assumes cloud cover means an event is cancelled|check the organiser's actual event announcement
CLOUD_DEVOPS|a deployment note omits the rollback procedure|document the recovery steps before the release review
CLOUD_FINOPS_BILLING|a cloud bill rises after a temporary test environment is left running|identify unused resources before proposing a larger budget
CNC_PRECISION_MACHINING|a job file does not match the drawing revision|ask the authorised operator to verify the approved version
COCKPIT_PREFLIGHT|a trainee skips an item while reading a practice checklist|return to the missed item with the instructor
CODING_WHITEBOARD_INT|a candidate starts coding before confirming the input constraints|ask clarifying questions and state the assumptions first
COFFEE_COUNTER|a takeaway cup has a name that does not match the order|check the order before taking the drink
COFFEE_SHOP_CUSTOMIZING|a customer wants less sweetness but orders a drink with a fixed recipe|ask which customisations the cafe can offer
COFFEE_TABLE_AREA|a shared coffee table is covered with unfinished craft materials|agree on where the materials can be stored
COFFEE_TEA_PLANTATIONS|a tour group compares fresh leaves with processed leaves as if they were identical|describe the processing stage of each sample
COGNITIVE_BIASES_DECISION|a team searches only for evidence supporting its preferred plan|include evidence that might challenge the initial preference
COLD_CHAIN_LOGISTICS|a delivery record has a gap in its temperature log|flag the missing period for a quality assessment
COMEDY_IMPROV_NIGHTS|a venue sells standing tickets that a visitor assumes include seats|check the ticket category before booking
COMMERCIAL_CONTRACTS_SLA|a service promise mentions response time but not resolution time|clarify what each time commitment measures
COMMERCIAL_OFFICE_LEASE|a quoted office rent excludes shared building charges|request a breakdown of the full monthly occupancy cost
COMMUNITY_GARDEN|new volunteers water beds already watered by another group|use a shared watering log
COMMUNITY_MODERATION|community members apply different interpretations of one posting rule|publish examples that clarify the rule's intended scope
COMMUNITY_RECYCLE_DAY|residents bring items the recycling drive cannot accept|publish an accepted-items list before collection day
COMMUNITY_VOLUNTEERING|more volunteers arrive than the coordinator has assigned tasks for|hold a short briefing and divide the available work
COMPANY_TOWN_HALLS|employees submit questions but do not know whether answers will be published|explain how unanswered questions will be followed up
COMPANY_VALUATION_BIZ|a classroom valuation treats an uncertain forecast as a guaranteed result|show the assumptions and compare alternative scenarios
COMPARING_PRICES_DEALS|a cheaper pack contains fewer items than the alternative|compare the unit prices rather than just the pack prices
COMPETITIVE_INTEL_BIZ|a competitor report includes a claim from an unidentified source|verify the source before presenting the claim
COMPUTER_DESK|a shared computer desk has cables across its walking route|ask the facility team to arrange the cables safely
COMPUTER_LAB|students save their work only on a shared classroom machine|follow the class instructions for saving a personal copy
COMPUTER_ROOM|a scheduled class finds the computer room already occupied|check the room booking with the coordinator
COMPUTER_STATION|a public computer session is about to end before a file is saved|save the file to an approved personal location
COMPUTER_VISION_OPS|an image model works in daylight but fails on night images|evaluate performance separately across lighting conditions
CONCEPT_PITCH_CLIENT|a client likes a design image but cannot see how it meets the brief|connect the design choices to the client's stated requirements
CONCERT_VENUE_ENTRY|a ticket includes a seat number but no entry gate|ask the venue which gate serves that seating section
CONDOMINIUM|residents receive conflicting messages about a shared lift closure|ask management for one confirmed maintenance notice
CONFERENCE_NETWORKING|an attendee gives a long introduction without inviting a reply|introduce one relevant interest and ask a short open question
CONFERENCE_REGISTRATION|a delegate's booking uses a different name from the badge list|show the confirmation to the registration team
CONFERENCE_ROOM|remote attendees cannot hear people at the far end of the table|test the room microphone with a remote participant
CONFERENCE_SEATING|a reserved accessible seat has been used for storing bags|clear the seat and its approach route
CONFERENCE_STAGE|a speaker cannot see the presentation timer from the lectern|agree on a visible timing signal before the session
CONFLICT_RESOLUTION_JOB|colleagues disagree about a handover and blame each other|describe the observable facts and agree on a clearer handover
CONSTRUCTION_MATERIALS|two deliveries use different labels for the same order|compare the delivery references with the purchase record
CONSTRUCTION_SITE_INSPECT|a walkthrough finds unfinished items but assigns no owners|record each item with an owner and a follow-up date
CONSUMER_BEHAVIOR_INSIGHTS|a survey asks shoppers why they prefer a brand before checking whether they use it|add a screening question before the preference questions
CONSUMER_PROTECTION_LAW|a training example omits the conditions attached to a refund offer|read the full offer before summarising its terms
CONTRACT_OEM_MFG|a buyer changes a specification after a sample has been approved|confirm the revised specification before discussing production
COOPERATIVE_ZERO_WASTE|a refill customer forgets to weigh the empty container|ask staff how to record the container weight
COPYWRITING_HEADLINES|an advertisement headline promises more than the product description supports|rewrite the headline to match the actual offer
COPY_ROOM|a print job uses the wrong paper size|check the printer settings before printing the remaining copies
CORPORATE_BOARD_GOV|meeting minutes list a proposal without recording the decision|confirm whether it was approved or only discussed
CORPORATE_ETHICS_ESG|an ethics report lists training attendance as proof that all misconduct has stopped|distinguish an activity measure from evidence of an outcome
CORPORATE_FINANCE_INVESTMENT|a classroom investment proposal compares returns without mentioning uncertainty|describe the assumptions and risks alongside the projected returns
CORPORATE_PR_BRANDING|a public company description no longer matches its current services|update the description using verified service information
CORPORATE_TAX_FILING|a practice filing checklist omits who will review the figures|assign a reviewer before the internal deadline
CORPORATE_TRAVEL_BOOK|a flight booking arrives before the business meeting time is confirmed|confirm the meeting schedule before finalising travel
CORPORATE_TREASURY|a cash forecast counts an invoice as paid before funds arrive|separate expected receipts from confirmed cash balances
CORPORATE_WELLNESS_PROG|a workplace activity is scheduled only during one shift|offer an alternative session for staff on other shifts
COST_ACCOUNTING_MARGIN|a product report confuses sales revenue with gross profit|show the cost deduction explicitly in the calculation
COUNSELING_ACTIVE_LISTEN|a listener gives solutions before understanding the speaker's concern|summarise the concern and check understanding first
COUNTRYSIDE|a walking group follows a road rather than the marked public path|check the route map at the next safe stopping point
COWORKING_SPACE_TOURS|a membership tour does not explain whether meeting rooms cost extra|ask for the booking rules and full pricing details
CRANE_AREA|a visitor approaches a marked restricted lifting area|remain outside the barrier and contact the site guide
CREDIT_RISK_SCORING|a lending case contains income records from different reporting periods|ask for comparable records before the case review
CRISIS_PR_STATEMENTS|a draft apology describes an incident but gives no next update time|state what is known and when another update will follow
CRITICAL_INFRA_CYBER|an exercise alert reaches the technical team but not the incident coordinator|test the notification chain during the drill
CROP_FIELD|a farm visit group cannot identify which rows are open to visitors|ask the guide to point out the permitted route
CROSSWALK|a meeting point is described as being beside either of two crossings|name the nearby building to make the location clear
CROSS_BORDER_DATA_LAW|a project inventory omits where its external service stores records|ask the service owner to document the storage locations
CROSS_BORDER_REMIT|a transfer estimate omits intermediary charges|ask for a breakdown of the possible fees
CROSS_CULTURAL_MEDIATION|two colleagues interpret silence in a meeting differently|ask each person to explain what they intended
CROSS_TEAM_ALIGNMENT|two teams use the same word for different delivery milestones|agree on shared definitions before setting the schedule
CUBICLE|a shared-office worker takes loud calls beside a quiet work area|move scheduled calls to the designated call space
CULINARY_KITCHEN_BRIGADE|two cooks assume the other is preparing the same order|confirm station responsibilities at the shift briefing
CULTURAL_HERITAGE_POLICY|a funding proposal considers visitor numbers but ignores maintenance|include preservation needs in the comparison
CULTURAL_PARADES_FEST|a festival changes its route without updating the volunteer map|distribute the revised route before the briefing
CURRENCY_EXCHANGE|a traveller compares exchange rates without including the commission|ask how much local currency the full transaction will provide
CURRICULUM_SYLLABUS_DESIGN|a course outcome requires discussion but its assessment tests only recall|align the assessment task with the intended outcome
CUSTOMER_HELP_LINE|a caller repeats the same information after being transferred|ask the agent to include the key details in the handover
CUSTOMER_SERVICE_DESK|a customer brings an item back without knowing the return process|ask which proof of purchase the desk accepts
CUSTOMS_AREA|a traveller is unsure which declaration queue applies|ask an authorised customs officer for guidance
CUSTOMS_IMPORT_EXPORT|a shipment's product description differs between two documents|resolve the description mismatch before the customs review
CYBERSECURITY|a team receives a password request through an unexpected message|verify the request through an established support channel
CYCLING_TRIATHLON_PREP|a training group's meeting notice omits the cycling route length|publish the distance and expected pace before registration
DAILY_ROUTINE|a student keeps forgetting a book needed for morning class|pack the school bag the night before
DATA_PRIVACY_COMPLIANCE|a form collects information without explaining its purpose|ask the owner to describe why each field is needed
DATA_SYSTEMS|two dashboards show different totals for the same period|compare their definitions and data refresh times
DEBATE_PERSUASION|a debate response attacks the speaker rather than the argument|address the claim and support the response with evidence
DECLINING_INVITATIONS|a friend invites someone to an event they cannot attend|decline clearly and thank the friend for the invitation
DECLUTTERING_MINIMALISM|a donation box contains borrowed belongings|separate borrowed items and arrange their return
DEI_WORKPLACE_INCLUSION|a meeting format prevents remote colleagues from contributing|offer a shared written channel and time for remote questions
DELEGATION_EMPOWERMENT|a delegated task has a deadline but no expected result|agree on the outcome and decision boundaries
DELIVERY_COUNTER|a parcel is ready but the collection notice lacks a reference|ask the delivery desk how to identify the parcel
DELIVERY_TRUCK|a truck reaches a warehouse before its unloading slot|contact the receiving team for waiting instructions
DELIVERY_VAN|a delivery address has no safe place specified for leaving a parcel|ask the recipient to confirm a suitable delivery arrangement
DENTAL_CHECKUP_CARE|a patient cannot remember when a previous dental visit took place|ask the clinic whether the date is in the appointment record
DEPARTMENT_STORE|a gift card works in only some departments|ask which departments accept the card before choosing an item
DEPARTURE_HALL|a flight display uses a different abbreviation from the booking|ask airline staff to confirm the matching flight number
DESCRIBING_SYMPTOMS_DAILY|a patient describes discomfort without saying when it began|write down the timing and describe it to the clinician
DESERTS_GLACIERS_POLAR|a geography report describes all deserts as hot|distinguish low precipitation from high temperature
DESERT_CACTI_SUCCULENTS|a plant display groups all thick-leaved plants under one name|check the labels and compare the plants' adaptations
DEVELOPMENT_BANKS_GRANTS|a grant draft promises an outcome without describing how it will be measured|add measurable indicators and a reporting plan
DEVICE_DISPLAY|a customer confuses a display model with a sealed item for sale|ask staff which stock is available to purchase
DEVICE_TRADE_IN_VALUE|an advertised trade-in value assumes a device condition not yet checked|request an assessment before relying on the quoted value
DEVSECOPS_PIPELINE_SEC|a build log exposes a test credential in plain text|remove the exposure and use the approved secret-handling process
DEV_REL_ADVOCACY|a developer tutorial skips the setup steps that beginners need|test the instructions from a clean starting environment
DIETARY_NEEDS_ALLERGIES|a menu description does not identify an ingredient a guest must avoid|ask the staff to check the ingredients rather than guessing
DIGITAL_ASSETS_POLICY|a classroom policy note treats an online rumour as a confirmed rule|verify the source and label uncertainty explicitly
DIGITAL_MAPS_NAVIGATION|a map points to a building's rear service entrance|ask the host for the public entrance location
DIGITAL_MARKETING_CONTENT|a campaign plan lists posts without defining their audience|identify the audience and purpose of each post
DIGITAL_MEDIA_PSYCHOLOGY|a class survey equates time online with a diagnosis|describe the observed behaviour without making a clinical claim
DIGITAL_PHOTO_SORTING|a family has several copies of the same photo in different folders|make a backup before organising duplicates
DIGITAL_PUBLIC_INFRA|a digital service plan assumes every resident has a smartphone|include an alternative access channel
DIGITAL_TRANSFORMATION|a company digitises a form without removing duplicate manual entry|map the full workflow before redesigning the process
DINING_AREA|a reservation requests a quiet table but is placed beside a large group|ask whether a quieter available table can be used
DINING_TABLE|family members set places for fewer people than expected|confirm the guest count before serving dinner
DINNER_PARTY_POTLUCK|every guest offers to bring dessert|coordinate a varied list of dishes before the party
DIPLOMATIC_PROTOCOL|a formal invitation uses an unconfirmed guest title|verify the preferred title with the guest's office
DISASTER_PREP_DRILLS|a practice evacuation announcement is mistaken for a real alert|clearly identify the drill and its purpose
DISASTER_RELIEF_COORD|two organisations deliver supplies to the same location while another is missed|share an updated distribution map
DISPLAY_AREA|a promotional display covers the product price labels|move the display so the prices remain visible
DOCK_AREA|a tour group reaches a dock without knowing which berth to use|confirm the berth with the tour organiser
DOCTORS_OFFICE|a patient wants to discuss several concerns in one appointment|prepare a short list and prioritise it with the clinician
DOCUMENTARY_FILMMAKING|an interview edit removes the context of a speaker's answer|review the surrounding footage before approving the cut
DOCUMENT_STORAGE|a stored box has a title but no date range|add an accurate date range to its catalogue entry
DRIP_IRRIGATION_WATER|a row of plants receives less water than the neighbouring row|ask the farm team to inspect the irrigation line
DRONE_UAV_OPERATIONS|a film crew assumes a property booking also grants drone permission|confirm the applicable permissions with the organiser
DRY_CLEANING_AREA|a garment collection ticket has an unclear pickup date|ask the cleaning service to confirm when it will be ready
`.trim().split('\n').map(line => line.split('|'));
