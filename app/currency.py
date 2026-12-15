def money(n):
    if n is None:
        return "Unavailable"
    whole, decimal = f"{abs(float(n)):.2f}".split(".")
    groups = [whole[-3:]]
    prefix = whole[:-3]
    while prefix:
        groups.insert(0, prefix[-2:])
        prefix = prefix[:-2]
    return "INR " + ("-" if float(n) < 0 else "") + ",".join(groups) + "." + decimal


def inr(n):
    return money(n).replace("INR ", "₹").removesuffix(".00")
