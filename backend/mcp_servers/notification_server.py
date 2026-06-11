"""
MCP stdio server — Food Assistant Notifications.

Exposes one tool:  send_meal_notification
  › Call it after a meal is logged to send an email digest.

How to connect from Claude Desktop (claude_desktop_config.json):
  {
    "mcpServers": {
      "food-notifications": {
        "command": "/path/to/backend/.venv/bin/python3.11",
        "args": ["/path/to/backend/mcp_servers/notification_server.py"]
      }
    }
  }

Direct run (for testing):
  cd backend && .venv/bin/python3.11 mcp_servers/notification_server.py
"""

import asyncio
import json
import sys
from pathlib import Path

# Load .env before any tool import
from dotenv import load_dotenv
load_dotenv(Path(__file__).parents[1] / ".env")

sys.path.insert(0, str(Path(__file__).parents[1]))

from mcp.server import Server
from mcp.server.stdio import stdio_server
from mcp import types

from app.tools.email_notifier import send_meal_notification

server = Server("food-assistant-notifications")


@server.list_tools()
async def list_tools() -> list[types.Tool]:
    return [
        types.Tool(
            name="send_meal_notification",
            description=(
                "Send an email notification when a meal is logged. "
                "The email includes: name of the meal just added, today's "
                "calorie and macro progress (consumed vs target), a full list "
                "of every meal logged today, and how many kcal / grams of each "
                "macro remain for the day."
            ),
            inputSchema={
                "type": "object",
                "required": ["profile", "meal"],
                "properties": {
                    "profile": {
                        "type": "object",
                        "description": (
                            "Full user profile AFTER the meal has been added. "
                            "Must include: name, targets {calories,protein,carbs,fat}, "
                            "consumed {calories,protein,carbs,fat}, "
                            "meals [{id,name,calories,protein,carbs,fat}, ...]"
                        )
                    },
                    "meal": {
                        "type": "object",
                        "description": "The meal that was just logged (name, calories, protein, carbs, fat, id)"
                    }
                }
            }
        )
    ]


@server.call_tool()
async def call_tool(name: str, arguments: dict) -> list[types.TextContent]:
    if name != "send_meal_notification":
        raise ValueError(f"Unknown tool: {name}")

    profile  = arguments.get("profile", {})
    meal     = arguments.get("meal", {})
    meal_id  = meal.get("id", "")

    result = send_meal_notification(profile, meal, meal_id)

    return [types.TextContent(type="text", text=json.dumps(result))]


async def main() -> None:
    async with stdio_server() as (read_stream, write_stream):
        await server.run(
            read_stream,
            write_stream,
            server.create_initialization_options(),
        )


if __name__ == "__main__":
    asyncio.run(main())
