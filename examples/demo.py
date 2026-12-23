"""Pretend agents that keep a running office busy: python examples/demo.py"""
import pathlib
import random
import sys
import threading
import time

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "clients"))
from agent_office import Office

JOBS = {
    "Gameplay programmer": [("Reading PlayerController.cs", "Read"), ("Editing PlayerController.cs", "Edit"), ("Compiling C#", "Bash")],
    "Test writer": [("Writing JumpTests.cs", "Write"), ("Running Unity tests", "Bash")],
    "Unity researcher": [("Searching the web", "WebSearch"), ("Writing up findings", None)],
}
office = Office()


def live(name, steps):
    while True:
        time.sleep(random.uniform(1, 6))
        with office.agent(name) as a:
            time.sleep(2)
            for task, tool in steps:
                a.working(task, tool)
                time.sleep(random.uniform(4, 8))
                if random.random() < 0.15:
                    a.waiting("Should jumping use coyote time?")
                    time.sleep(5)
        time.sleep(random.uniform(10, 18))


if not office.send(agent="Test writer", status="idle"):
    sys.exit("The office is not running. Start it with: node server.js")
for item in JOBS.items():
    threading.Thread(target=live, args=item, daemon=True).start()
print("Agents are at work. Press Ctrl+C to stop.")
try:
    while True:
        time.sleep(1)
except KeyboardInterrupt:
    for n in JOBS:
        office.agent(n).leave()
