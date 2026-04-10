PlayOn Sports × Georgia Tech
Hackathon
Challenge: From the Field to the Feed
Welcome from PlayOn Sports
PlayOn Sports is the home of high school athletics, powering MaxPreps, the NFHS
Network, and GoFan (the leading ticketing platform for high school events), which
together reach millions of student-athletes, coaches, fans, and families across the
country. Every Friday night, every tournament weekend, we're there capturing the
moments that matter most to these communities.
We're stoked to bring this challenge to Georgia Tech. What you build this weekend
sits at the intersection of computer vision, sports media, and the way fans actually
consume content today.
The Problem
High school sports produce incredible moments every single week: buzzerbeaters, pick-sixes, walk-off hits, posterizations. But today, fans have to go
looking for them. You navigate to a team page, find a game, and hunt down a
highlight. It's a destination experience in a world that's gone full discovery.
Meanwhile, fans live on TikTok, Instagram Reels, and YouTube Shorts. They open
an app and content finds them. A big dunk from a gym in Georgia. A gamewinning touchdown from a Friday night in Texas. A walk-off from some school in
Kentucky they've never heard of.
The catch is that sports broadcasts are shot in landscape, and social content lives
in portrait. Automatically converting a broadcast clip into a vertical video that
keeps the ball and the action centered is a genuinely hard computer vision
problem, and one that the sports media industry hasn't cleanly solved.
The Challenge
PlayOn Sports × Georgia Tech Hackathon 1
Take landscape sports clips and automatically convert them to portrait (9:16)
vertical video, intelligently centered on the ball and key action.
You're primarily solving a video problem:
1. The conversion problem. Given a landscape (16:9) clip of a football or
basketball play, produce a portrait (9:16) version where the ball and key action
stay centered throughout. The crop should feel intentional, not like a
wandering box.
2. The display problem. Give us some way to watch the converted clips. A
simple viewer that lets us compare the original and the output side by side is
enough. The video quality is what we care about most.
What We're Giving You
100+ real big-play clips from actual high school football and basketball games:
touchdowns, interceptions, dunks, buzzer-beaters, and more. These are your raw
material.
All clips are provided in their original landscape (16:9) format, ready for your
conversion work.
What We Want to See
1. Ball and Action Tracking
The core technical problem. Given a landscape sports clip, your system should:
Detect and track the ball (football, basketball) and key players through the clip
Use that tracking data to determine the optimal portrait crop window at each
frame
Keep the crop smooth, no jarring jumps, while keeping the action centered
Handle moments where the ball isn't visible by using player positioning and
motion as fallback signals
2. Portrait Video Output
Convert the tracked clip to 9:16 (portrait) format
PlayOn Sports × Georgia Tech Hackathon 2
Produce output that looks clean and intentional, not just a cropped box that
wanders around the screen
Handle fast-paced action: the crop should follow a play downfield, track a fast
break, stay on the shooter at the moment of release
3. A Way to View the Results
Show the converted clips in some form. A simple side-by-side viewer, a basic
gallery, a scrollable feed, whatever works
Being able to watch the landscape original next to the portrait output is the
goal
This part doesn't need to be fancy; the video is the deliverable
Technical Guidance and Ideas
You have full creative freedom on the technical approach. Some directions worth
considering:
For tracking: Computer vision models (YOLO, MediaPipe, ByteTrack) can give you
object detection and player/ball tracking out of the box. Optical flow can help
smooth transitions between frames when the ball disappears. You don't need to
solve every sport perfectly — nailing football or basketball tracking cleanly is a
genuine win.
For the portrait crop: A simple moving window centered on your tracked point is a
solid baseline. Smoothing functions (low-pass filtering, Kalman filters) help
prevent the crop from jerking around. Consider "look ahead" logic: if the ball is
heading right, bias the crop in that direction.
For the viewer: Pre-processing the clips ahead of time is totally valid; you don't
need real-time conversion for the demo. Build whatever viewer gets your output
on screen fastest so the conversion quality can be evaluated.
Judging Criteria
Area What We're Looking For
Tracking Does the crop follow the action intelligently? Is the ball or key player
PlayOn Sports × Georgia Tech Hackathon 3
Area What We're Looking For
quality consistently centered?
Output quality Does the portrait video look good? Is the crop smooth and intentional?
Creativity Did you push beyond the baseline in an interesting direction?
What a Great Demo Looks Like
Take 5-10 of the provided clips through your full process
Show the original landscape clip alongside the portrait output. Let the
difference speak for itself
Tell us what you'd tackle next if you had another 48 hours
Deliverables
Working demo (live or video walkthrough)
Brief presentation (5 minutes max) covering your approach, what worked,
what didn't, and what's next
Code repository (GitHub link). It doesn't have to be clean, just accessible
A Note on Scope and Scale
You don't need to solve every edge case. A system that tracks a basketball or
football really well across 10 clips and produces clean portrait output is a strong
submission. Depth beats breadth here.
That said, the sports media industry processes an enormous volume of content
across a full season of football and basketball. If a conversion process costs $2
per clip to run, that math gets painful fast at scale. It doesn't need to be fully
solved this weekend, but the strongest submissions will think about it: Are there
cheaper inference options? Can you batch efficiently? Is there a lighter-weight
model that gets you 80% of the quality at 10% of the cost? Even a slide or two on
how you'd approach this at scale goes a long way.
The best outcome is a demo where the portrait output makes you forget it wasn't
shot that way.
PlayOn Sports × Georgia Tech Hackathon 4
Questions?
PlayOn Sports team members will be on-site throughout the hackathon. Grab us
whenever — we're happy to help.
Good luck. Go make some highlights.
PlayOn Sports — MaxPreps · NFHS Network · GoFan
PlayOn Sports × Georgia Tech Hackathon 5