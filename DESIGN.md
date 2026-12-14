# Kite Lane design notes

## Idea
A homestay is a family, not a building. The host family walks the guest from the last bus stop to the house and round the village, in their own words, on a model-railway style miniature map with a tilt-shift blur.

## Lane (kept apart from every other Compass page)
- Ground: faded sky blue `#BFD9EA`; night ground `#0A2B33`.
- Ink: deep teal `#0E4A55`; paper `#FBF7EE`.
- Accent: postbox red `#D2261C`, used only for the stamp, the active pin, the kite and the pin badges.
- Type: Caprasimo (display), Spline Sans (body), Caveat (only for the host's notes).

## Story
Chapter zero is the hero over the whole village. Seven pins follow; in each one a walker hops along the dashed route, the camera flies to the pin, then the pin's photo opens as a circle from the pin's screen position and settles from 1.3x to 1x as you scroll into it. At pin 7 the map turns to night: windows light up, stars and fireflies come out.

## Navigation
A hand-drawn map legend card, top right (a button on phones): numbered pins, "Look around" and "Write a postcard". The current pin fills red.

## Gallery
A tilted photo reel disc beside a print viewer. Arrows, the buttons or the arrow keys turn it.

## Form
A postcard. The front is a picture; "Turn over and write" flips it. The message side takes a note and a name; the address side takes arrival date, nights, adults, children and a phone number. "Post it" checks the card, drops a perforated red stamp and a postmark, then offers the message for WhatsApp or email to Compass Digital. Nothing is booked or paid.

## Fallbacks
- No WebGL: the story runs on an SVG map tilted in CSS perspective; photos still open from the pins.
- Reduced motion or no JS: a plain stack of chapters with their photos.
