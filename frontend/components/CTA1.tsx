"use client";

import { MoveRight, PhoneCall } from "lucide-react";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import Link from "next/link";
import { motion } from "framer-motion";

export const CTA1 = () => (
    <div className="w-full py-16 lg:py-20">
        <div className="container mx-auto px-4">
            <motion.div
                initial={{ opacity: 0, y: 50 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-100px" }}
                transition={{ duration: 0.7, ease: "easeOut" }}
                className="flex flex-col text-center bg-gradient-to-br from-[hsl(var(--muted))] to-[hsl(var(--background))] rounded-3xl p-8 lg:p-14 gap-8 items-center shadow-2xl border border-[hsl(var(--border))]"
            >
                <motion.div
                    initial={{ scale: 0.9, opacity: 0 }}
                    whileInView={{ scale: 1, opacity: 1 }}
                    transition={{ delay: 0.2, duration: 0.5 }}
                >
                    <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-[hsl(var(--primary))]/10 text-[hsl(var(--primary))] border border-[hsl(var(--primary))]/20">
                        Get started
                    </span>
                </motion.div>
                <div className="flex flex-col gap-4">
                    <h3 className="text-3xl md:text-5xl tracking-tighter max-w-3xl font-bold text-[hsl(var(--foreground))]">
                        Ready to enjoy fresh,{" "}
                        <span className="bg-gradient-to-r from-[hsl(var(--primary))] to-[hsl(var(--secondary))] bg-clip-text text-transparent">
                            homemade meals
                        </span>{" "}
                        every day?
                    </h3>
                    <p className="text-lg leading-relaxed tracking-tight text-[hsl(var(--muted-foreground))] max-w-2xl mx-auto">
                        Join thousands of satisfied customers who trust us for their daily tiffin needs.
                        Whether you're ordering delicious meals or running a tiffin service, we've got you covered.
                    </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-4">
                    <Link href="/login">
                        <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
                            <Button className="gap-2 px-8 py-6 text-lg bg-[hsl(var(--primary))] hover:bg-[hsl(var(--primary-dark))] text-white shadow-lg hover:shadow-xl transition-all duration-200 rounded-xl">
                                Start Ordering <MoveRight className="w-5 h-5" />
                            </Button>
                        </motion.div>
                    </Link>
                    <Link href="/login?role=vendor">
                        <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
                            <Button
                                className="gap-2 px-8 py-6 text-lg border-2 border-[hsl(var(--primary))] hover:bg-[hsl(var(--primary))]/10 transition-all duration-200 rounded-xl"
                                variant="outline"
                            >
                                List Your Service <PhoneCall className="w-5 h-5" />
                            </Button>
                        </motion.div>
                    </Link>
                </div>
            </motion.div>
        </div>
    </div>
);
